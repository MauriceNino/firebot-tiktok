/** Event names of the underlying library that this plugin consumes. */
export type LiveEventName =
  | "chat"
  | "gift"
  | "follow"
  | "share"
  | "like"
  | "member"
  | "roomUser"
  | "streamEnd"
  | "subNotify"
  | "superFanJoin"
  | "emote"
  | "questionNew"
  | "pollMessage"
  | "roomPin"
  | "imDelete"
  | "linkMicBattle"
  | "linkMicArmies"
  | "goalUpdate"
  | "connected"
  | "disconnected"
  | "error";

/**
 * The small slice of `TikTokLiveConnection` the plugin depends on. Keeping it
 * this narrow lets the connection manager be tested with a fake.
 */
export interface LiveConnection {
  readonly isConnected: boolean;
  on(event: LiveEventName, handler: (payload: unknown) => void): void;
  removeAllListeners(): void;
  connect(): Promise<unknown>;
  disconnect(): Promise<void>;
  fetchIsLive(): Promise<boolean>;
}

export interface ConnectionOptions {
  /** TikTok username without the leading @. */
  username: string;
  /** Optional Euler Stream API key. Never log this. */
  apiKey?: string | undefined;
}

export type ConnectionFactory = (options: ConnectionOptions) => LiveConnection;

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}
