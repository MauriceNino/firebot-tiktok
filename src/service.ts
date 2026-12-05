import { ConnectionManager } from "./connection/connection-manager";
import { describeError } from "./connection/errors";
import type { ConnectionFactory, LiveConnection, Logger } from "./connection/types";
import { EVENT_SOURCE_ID, MetaKey } from "./events/ids";
import {
  type MappedEvent,
  mapChat,
  mapConnected,
  mapDisconnected,
  mapFollow,
  mapLike,
  mapMemberJoin,
  mapShare,
  mapStreamEnd,
  mapViewerCount,
  parseGiftUpdate,
} from "./mapping/events";
import { GiftStreakTracker } from "./mapping/gift-streaks";

export interface ServiceSettings {
  username: string;
  autoConnect: boolean;
  apiKey: string;
}

export interface ServiceDeps {
  factory: ConnectionFactory;
  logger: Logger;
  /** Triggers a Firebot event, e.g. `firebot.events.trigger`. */
  trigger: (sourceId: string, eventId: string, meta: Record<string, unknown>) => Promise<void>;
  isFatalError?: (error: unknown) => boolean;
  getRetryAfterMs?: (error: unknown) => number | undefined;
  stableAfterMs?: number;
  random?: () => number;
}

/** Accepts `@name`, whitespace and a pasted profile URL; returns the bare name. */
export function normalizeUsername(input: string): string {
  const trimmed = input.trim();
  const fromUrl = /tiktok\.com\/@([^/?#\s]+)/i.exec(trimmed)?.[1];
  return (fromUrl ?? trimmed).replace(/^@+/, "").trim();
}

/**
 * Glue between the connection manager, the payload mappers and Firebot's event
 * system. One instance lives for the lifetime of the loaded plugin.
 */
export class TikTokService {
  private readonly manager: ConnectionManager;
  private readonly gifts: GiftStreakTracker;
  private settings: ServiceSettings = { username: "", autoConnect: false, apiKey: "" };
  private lastViewerCount = -1;

  constructor(private readonly deps: ServiceDeps) {
    this.gifts = new GiftStreakTracker((event) => this.emit(event));
    this.manager = new ConnectionManager({
      factory: deps.factory,
      logger: deps.logger,
      ...(deps.isFatalError ? { isFatalError: deps.isFatalError } : {}),
      ...(deps.getRetryAfterMs ? { getRetryAfterMs: deps.getRetryAfterMs } : {}),
      ...(deps.stableAfterMs === undefined ? {} : { stableAfterMs: deps.stableAfterMs }),
      ...(deps.random ? { random: deps.random } : {}),
      hooks: {
        attach: (connection) => this.attach(connection),
        onConnected: () => {
          this.lastViewerCount = -1;
          this.emit(mapConnected(this.settings.username));
        },
        onDisconnected: (reason) => {
          this.gifts.flushAll();
          this.emit(mapDisconnected(this.settings.username, reason));
        },
      },
    });
  }

  get state() {
    return this.manager.state;
  }

  /** Applies new settings: stops the current connection, restarts if enabled. */
  async configure(settings: ServiceSettings): Promise<void> {
    this.settings = { ...settings, username: normalizeUsername(settings.username) };
    await this.manager.stop();
    this.gifts.clear();
    if (this.settings.autoConnect) {
      await this.connect();
    }
  }

  /** Connects with the current settings regardless of the auto-connect toggle. */
  async connect(): Promise<void> {
    const { username, apiKey } = this.settings;
    if (!username) {
      this.deps.logger.warn("No TikTok username configured. Set one in the plugin settings.");
      return;
    }
    await this.manager.start({ username, apiKey: apiKey || undefined });
  }

  /** Full teardown for plugin unload. */
  async dispose(): Promise<void> {
    await this.manager.stop();
    this.gifts.clear();
  }

  private attach(connection: LiveConnection): void {
    const on = (event: Parameters<LiveConnection["on"]>[0], handle: (payload: unknown) => void) =>
      connection.on(event, (payload) => {
        try {
          handle(payload);
        } catch (error) {
          this.deps.logger.warn(
            `Failed to handle TikTok "${event}" event: ${describeError(error)}`,
          );
        }
      });

    on("chat", (p) => this.emit(mapChat(p)));
    on("follow", (p) => this.emit(mapFollow(p)));
    on("share", (p) => this.emit(mapShare(p)));
    on("like", (p) => this.emit(mapLike(p)));
    on("member", (p) => this.emit(mapMemberJoin(p)));
    on("gift", (p) => this.gifts.handle(parseGiftUpdate(p)));
    on("roomUser", (p) => {
      const event = mapViewerCount(p);
      const count = Number(event.meta[MetaKey.viewerCount]);
      if (count !== this.lastViewerCount) {
        this.lastViewerCount = count;
        this.emit(event);
      }
    });
    on("streamEnd", () => {
      this.gifts.flushAll();
      this.emit(mapStreamEnd(this.settings.username));
    });
  }

  private emit(event: MappedEvent): void {
    this.deps.trigger(EVENT_SOURCE_ID, event.eventId, event.meta).catch((error: unknown) => {
      this.deps.logger.warn(`Failed to trigger "${event.eventId}": ${describeError(error)}`);
    });
  }
}
