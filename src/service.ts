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
import { type ChatFeedItem, buildChatFeedItem } from "./mapping/chat-feed";
import { pick } from "./mapping/fields";
import { BattleTracker } from "./mapping/battles";
import { ChatHistory } from "./mapping/chat-history";
import { DEFAULT_STREAK_IDLE_MS, GiftStreakTracker } from "./mapping/gift-streaks";
import {
  MEMBER_ACTION_SUBSCRIBED,
  mapEmote,
  mapGoalUpdate,
  mapMessagePinned,
  mapQuestion,
  mapSubscribe,
  mapSuperFan,
} from "./mapping/interactions";
import { PollTracker } from "./mapping/polls";

export interface ServiceSettings {
  username: string;
  apiKey: string;
  /** Show TikTok chat in Firebot's dashboard chat feed. Defaults to on. */
  showInChatFeed?: boolean;
  /** Event ids (e.g. `like`) that are not triggered in Firebot. */
  disabledEvents?: readonly string[];
  /** How long a gift streak may stay silent before it is emitted anyway. */
  giftStreakTimeoutMs?: number;
}

export interface ServiceDeps {
  factory: ConnectionFactory;
  logger: Logger;
  /** Triggers a Firebot event, e.g. `firebot.events.trigger`. */
  trigger: (sourceId: string, eventId: string, meta: Record<string, unknown>) => Promise<void>;
  isFatalError?: (error: unknown) => boolean;
  /** Errors meaning the streamer is not live, e.g. `UserOfflineError`. */
  isOfflineError?: (error: unknown) => boolean;
  getRetryAfterMs?: (error: unknown) => number | undefined;
  stableAfterMs?: number;
  random?: () => number;
  /** Shows the user a message they should act on, e.g. `firebot.notifications.add`. */
  notify?: (notification: ServiceNotification) => void;
  /** Called whenever the connection to TikTok is established or lost. */
  onConnectionChange?: (connected: boolean) => void;
  /** Adds an item to Firebot's dashboard chat feed. */
  sendToChatFeed?: (item: ChatFeedItem) => void;
}

export interface ServiceNotification {
  title: string;
  message: string;
  type: "info" | "alert";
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
  private readonly battles = new BattleTracker(() => this.settings.username);
  private readonly polls = new PollTracker();
  private readonly chatHistory = new ChatHistory();
  private settings: ServiceSettings = { username: "", apiKey: "" };
  private lastViewerCount = -1;
  /** The "waiting for stream" notification is shown once per connect. */
  private waitingNotified = false;

  constructor(private readonly deps: ServiceDeps) {
    this.gifts = new GiftStreakTracker((event) => this.emit(event));
    this.manager = new ConnectionManager({
      factory: deps.factory,
      logger: deps.logger,
      ...(deps.isFatalError ? { isFatalError: deps.isFatalError } : {}),
      ...(deps.isOfflineError ? { isOfflineError: deps.isOfflineError } : {}),
      ...(deps.getRetryAfterMs ? { getRetryAfterMs: deps.getRetryAfterMs } : {}),
      ...(deps.stableAfterMs === undefined ? {} : { stableAfterMs: deps.stableAfterMs }),
      ...(deps.random ? { random: deps.random } : {}),
      hooks: {
        attach: (connection) => this.attach(connection),
        onStateChange: (state) => {
          // Waiting for an offline streamer counts as "ready" for Firebot's
          // toggle; otherwise it spins until the stream starts.
          this.deps.onConnectionChange?.(state === "connected" || state === "waiting-for-live");
          if (state === "waiting-for-live" && !this.waitingNotified) {
            this.waitingNotified = true;
            this.notifyWaitingForLive();
          }
        },
        onFatalError: (message) => {
          try {
            this.deps.notify?.({
              title: "TikTok LIVE: cannot connect",
              message: `Could not connect to @${this.settings.username}: ${message}`,
              type: "alert",
            });
          } catch (error) {
            this.deps.logger.warn(`Failed to show notification: ${describeError(error)}`);
          }
        },
        onConnected: () => {
          this.lastViewerCount = -1;
          this.resetRoomState();
          this.emit(mapConnected(this.settings.username));
        },
        onDisconnected: (reason) => {
          this.gifts.flushAll();
          this.emit(mapDisconnected(this.settings.username, reason));
        },
      },
    });
  }

  private notifyWaitingForLive(): void {
    try {
      this.deps.notify?.({
        title: "TikTok LIVE: waiting for stream",
        message: `@${this.settings.username} is not live. The plugin is ready and keeps checking in the background.`,
        type: "info",
      });
    } catch (error) {
      this.deps.logger.warn(`Failed to show notification: ${describeError(error)}`);
    }
  }

  get state() {
    return this.manager.state;
  }

  /** The configured TikTok username (normalized, without @). */
  get username(): string {
    return this.settings.username;
  }

  /**
   * Applies new settings. If the username or API key changed and a connection
   * was running (or trying to), it is restarted with them; otherwise nothing
   * connects until Firebot's connection toggle asks for it. Other settings
   * apply immediately without reconnecting.
   */
  async configure(settings: ServiceSettings): Promise<void> {
    const next = { ...settings, username: normalizeUsername(settings.username) };
    this.gifts.setIdleMs(next.giftStreakTimeoutMs ?? DEFAULT_STREAK_IDLE_MS);
    const connectionChanged =
      next.username !== this.settings.username || next.apiKey !== this.settings.apiKey;
    if (!connectionChanged) {
      // Only event options changed: apply them without dropping the stream.
      this.settings = next;
      return;
    }
    const wasActive = this.manager.state !== "idle";
    await this.stopAndReport("settings changed");
    this.settings = next;
    if (wasActive) {
      await this.connect();
    }
  }

  /** Connects with the current settings. */
  async connect(): Promise<void> {
    const { username, apiKey } = this.settings;
    if (!username) {
      this.deps.logger.warn("No TikTok username configured. Set one in the plugin settings.");
      return;
    }
    this.waitingNotified = false;
    await this.manager.start({ username, apiKey: apiKey || undefined });
  }

  /** Disconnects and stays disconnected until `connect()` or new settings. */
  async disconnect(): Promise<void> {
    await this.stopAndReport("disconnected by user");
  }

  /**
   * Stops the connection. The manager removes its listeners before closing the
   * socket, so a deliberate stop of a live connection has to emit the
   * disconnect event itself (using the settings the connection ran with).
   */
  private async stopAndReport(reason: string): Promise<void> {
    const wasConnected = this.manager.state === "connected";
    const username = this.settings.username;
    await this.manager.stop();
    if (wasConnected) {
      this.gifts.flushAll();
      this.emit(mapDisconnected(username, reason));
    }
    this.gifts.clear();
  }

  /** Full teardown for plugin unload. */
  async dispose(): Promise<void> {
    await this.manager.stop();
    this.gifts.clear();
    this.resetRoomState();
  }

  /** Forgets per-stream state (battles, polls, recent chat) on (re)connect. */
  private resetRoomState(): void {
    this.battles.clear();
    this.polls.clear();
    this.chatHistory.clear();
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

    on("chat", (p) => {
      const event = mapChat(p);
      this.chatHistory.remember(event.meta);
      this.emit(event);
      this.showInChatFeed(p, event);
    });
    on("follow", (p) => this.emit(mapFollow(p)));
    on("share", (p) => this.emit(mapShare(p)));
    on("like", (p) => this.emit(mapLike(p)));
    on("member", (p) => {
      // TikTok also announces subscriptions as a member message; those are
      // covered by the Subscribe event and are not a viewer joining.
      if (pick(p, "action") !== MEMBER_ACTION_SUBSCRIBED) {
        this.emit(mapMemberJoin(p));
      }
    });
    on("gift", (p) => this.gifts.handle(parseGiftUpdate(p)));
    on("roomUser", (p) => {
      const event = mapViewerCount(p);
      const count = Number(event.meta[MetaKey.viewerCount]);
      if (count !== this.lastViewerCount) {
        this.lastViewerCount = count;
        this.emit(event);
      }
    });
    const emitIf = (event: MappedEvent | undefined) => event && this.emit(event);
    const emitAll = (list: MappedEvent[]) => {
      for (const event of list) {
        this.emit(event);
      }
    };
    on("subNotify", (p) => emitIf(mapSubscribe(p)));
    on("superFanJoin", (p) => this.emit(mapSuperFan(p)));
    on("emote", (p) => this.emit(mapEmote(p)));
    on("questionNew", (p) => this.emit(mapQuestion(p)));
    on("pollMessage", (p) => emitIf(this.polls.map(p)));
    on("roomPin", (p) => emitIf(mapMessagePinned(p)));
    on("imDelete", (p) => emitAll(this.chatHistory.handleDelete(p)));
    on("linkMicBattle", (p) => emitAll(this.battles.handleBattle(p)));
    on("linkMicArmies", (p) => emitAll(this.battles.handleArmies(p)));
    on("goalUpdate", (p) => this.emit(mapGoalUpdate(p)));
    on("streamEnd", () => {
      this.gifts.flushAll();
      this.emit(mapStreamEnd(this.settings.username));
    });
  }

  /** Shows a chat message in Firebot's dashboard chat feed. Never throws. */
  private showInChatFeed(payload: unknown, event: MappedEvent): void {
    if (!this.deps.sendToChatFeed || this.settings.showInChatFeed === false) {
      return;
    }
    try {
      this.deps.sendToChatFeed(buildChatFeedItem(payload, event.meta));
    } catch (error) {
      this.deps.logger.warn(
        `Failed to show chat message in the chat feed: ${describeError(error)}`,
      );
    }
  }

  private emit(event: MappedEvent): void {
    if (this.settings.disabledEvents?.includes(event.eventId)) {
      return;
    }
    this.deps.trigger(EVENT_SOURCE_ID, event.eventId, event.meta).catch((error: unknown) => {
      this.deps.logger.warn(`Failed to trigger "${event.eventId}": ${describeError(error)}`);
    });
  }
}
