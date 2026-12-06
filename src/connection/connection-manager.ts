import { DEFAULT_BACKOFF, type BackoffOptions, backoffDelay } from "./backoff";
import { describeError } from "./errors";
import type { ConnectionFactory, ConnectionOptions, LiveConnection, Logger } from "./types";

export type ConnectionState =
  | "idle"
  | "connecting"
  | "waiting-for-live"
  | "connected"
  | "reconnecting"
  /** Gave up: the configuration is invalid (e.g. malformed username). */
  | "failed";

export interface ConnectionHooks {
  /** Register all event listeners here. Runs BEFORE `connect()`. */
  attach(connection: LiveConnection): void;
  onStateChange?(state: ConnectionState): void;
  onConnected?(): void;
  /** Fired when an established connection is lost (not on deliberate stop). */
  onDisconnected?(reason: string): void;
  /** Fired when the manager gives up because retrying is pointless. */
  onFatalError?(message: string): void;
}

export interface ConnectionManagerDeps {
  factory: ConnectionFactory;
  logger: Logger;
  hooks: ConnectionHooks;
  /** Errors for which retrying is pointless. */
  isFatalError?: (error: unknown) => boolean;
  /** Server-requested wait (ms) carried by an error, e.g. a rate limit. */
  getRetryAfterMs?: (error: unknown) => number | undefined;
  /** How long a connection must stay up before the backoff counter resets. */
  stableAfterMs?: number;
  backoff?: BackoffOptions;
  random?: () => number;
  /** How often to re-check whether an offline streamer went live. */
  liveCheckSeconds?: number;
}

const DEFAULT_LIVE_CHECK_SECONDS = 60;

/**
 * A connection only counts as healthy after surviving this long. Without it, a
 * connection that is accepted and dropped again right away would reset the
 * backoff every time and retry at the minimum delay forever.
 */
export const DEFAULT_STABLE_AFTER_MS = 45_000;

/** Upper bound for a server-requested wait, so a bogus value can't park us for hours. */
export const MAX_RETRY_AFTER_MS = 15 * 60_000;

/**
 * Owns exactly one TikTok connection at a time: connects, waits for offline
 * streamers, reconnects with backoff, and tears everything down on `stop()`.
 *
 * Every attempt runs under a generation number; callbacks from a superseded
 * or stopped attempt are ignored, so late events can't resurrect a connection.
 */
export class ConnectionManager {
  private generation = 0;
  private current: LiveConnection | undefined;
  private abort: AbortController | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private stableTimer: ReturnType<typeof setTimeout> | undefined;
  private options: ConnectionOptions | undefined;
  private attempts = 0;
  private currentState: ConnectionState = "idle";

  constructor(private readonly deps: ConnectionManagerDeps) {}

  get state(): ConnectionState {
    return this.currentState;
  }

  /** Starts (or restarts with new options) the connection loop. */
  async start(options: ConnectionOptions): Promise<void> {
    await this.stop();
    const gen = ++this.generation;
    this.options = options;
    this.attempts = 0;
    void this.attempt(gen);
  }

  /** Disconnects and cancels every pending timer and request. Idempotent. */
  async stop(): Promise<void> {
    this.generation++;
    this.clearRetryTimer();
    this.clearStableTimer();
    const connection = this.current;
    const abort = this.abort;
    this.current = undefined;
    this.abort = undefined;
    abort?.abort();
    await this.teardown(connection);
    this.setState("idle");
  }

  private isCurrent(gen: number): boolean {
    return gen === this.generation;
  }

  private async attempt(gen: number): Promise<void> {
    const options = this.options;
    if (!options || !this.isCurrent(gen)) {
      return;
    }
    const { logger, hooks } = this.deps;
    const secrets = [options.apiKey];

    this.setState(this.attempts === 0 ? "connecting" : "reconnecting");

    const connection = this.deps.factory(options);
    const abort = new AbortController();
    this.current = connection;
    this.abort = abort;

    connection.on("connected", () => {
      if (this.isCurrent(gen)) {
        this.markConnected();
      }
    });
    connection.on("disconnected", (payload) => {
      if (!this.isCurrent(gen)) {
        return;
      }
      const reason = describeDisconnect(payload);
      logger.warn(`Disconnected from TikTok LIVE (${reason}).`);
      hooks.onDisconnected?.(reason);
      void this.scheduleReconnect(gen);
    });
    connection.on("error", (payload) => {
      if (!this.isCurrent(gen)) {
        return;
      }
      logger.warn(`TikTok connection error: ${describeError(payload, secrets)}`);
      // The library reports recoverable problems (e.g. one undecodable
      // message) through the same event. Only restart if the socket is gone.
      if (this.currentState === "connected" && !connection.isConnected) {
        hooks.onDisconnected?.("connection error");
        void this.scheduleReconnect(gen);
      }
    });

    // Listeners first: the initial response can already contain messages.
    hooks.attach(connection);

    try {
      if (!(await connection.fetchIsLive())) {
        if (!this.isCurrent(gen)) {
          return;
        }
        logger.info(`@${options.username} is not live. Waiting for the stream to start.`);
        this.setState("waiting-for-live");
        await connection.waitUntilLive(
          this.deps.liveCheckSeconds ?? DEFAULT_LIVE_CHECK_SECONDS,
          abort.signal,
        );
        if (!this.isCurrent(gen)) {
          return;
        }
        this.setState("connecting");
      }
      await connection.connect();
      if (this.isCurrent(gen) && this.currentState !== "connected") {
        this.markConnected();
      }
    } catch (error) {
      if (!this.isCurrent(gen) || abort.signal.aborted) {
        return;
      }
      const message = describeError(error, secrets);
      if (this.deps.isFatalError?.(error)) {
        logger.error(`Cannot connect, not retrying: ${message}`);
        this.setState("failed");
        hooks.onFatalError?.(message);
        await this.teardown(connection);
        return;
      }
      logger.warn(`Connecting to TikTok LIVE failed: ${message}`);
      await this.scheduleReconnect(gen, this.deps.getRetryAfterMs?.(error));
    }
  }

  private markConnected(): void {
    // The backoff only resets once the connection has proven stable.
    this.clearStableTimer();
    const generation = this.generation;
    this.stableTimer = setTimeout(() => {
      this.stableTimer = undefined;
      if (this.isCurrent(generation) && this.currentState === "connected") {
        this.attempts = 0;
      }
    }, this.deps.stableAfterMs ?? DEFAULT_STABLE_AFTER_MS);
    this.setState("connected");
    this.deps.logger.info(`Connected to TikTok LIVE as @${this.options?.username ?? "?"}.`);
    this.deps.hooks.onConnected?.();
  }

  private async scheduleReconnect(gen: number, retryAfterMs?: number): Promise<void> {
    if (!this.isCurrent(gen) || this.retryTimer) {
      return;
    }
    this.clearStableTimer();
    const connection = this.current;
    this.current = undefined;
    this.abort?.abort();
    this.abort = undefined;
    await this.teardown(connection);
    if (!this.isCurrent(gen) || this.retryTimer) {
      return;
    }

    const backoff = backoffDelay(
      this.attempts,
      this.deps.backoff ?? DEFAULT_BACKOFF,
      this.deps.random,
    );
    // Never retry sooner than the server asked us to.
    const requested = Math.min(Math.max(retryAfterMs ?? 0, 0), MAX_RETRY_AFTER_MS);
    const delay = Math.max(backoff, requested);
    this.attempts++;
    this.setState("reconnecting");
    this.deps.logger.info(
      `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${this.attempts}${requested > backoff ? ", as requested by the server" : ""}).`,
    );
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.attempt(gen);
    }, delay);
  }

  private clearStableTimer(): void {
    if (this.stableTimer) {
      clearTimeout(this.stableTimer);
      this.stableTimer = undefined;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
  }

  private async teardown(connection: LiveConnection | undefined): Promise<void> {
    if (!connection) {
      return;
    }
    try {
      connection.removeAllListeners();
      // Also when not yet "connected": an in-flight connect() must be closed.
      await connection.disconnect();
    } catch (error) {
      this.deps.logger.debug(
        `Ignoring error while closing connection: ${describeError(error, [this.options?.apiKey])}`,
      );
    }
  }

  private setState(state: ConnectionState): void {
    if (this.currentState === state) {
      return;
    }
    this.currentState = state;
    this.deps.hooks.onStateChange?.(state);
  }
}

function describeDisconnect(payload: unknown): string {
  if (typeof payload === "object" && payload !== null) {
    const { code, reason } = payload as { code?: unknown; reason?: unknown };
    const text = typeof reason === "string" && reason ? reason : "no reason given";
    return typeof code === "number" ? `code ${code}: ${text}` : text;
  }
  return "no reason given";
}
