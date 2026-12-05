import { vi } from "vitest";
import type { LiveConnection, LiveEventName, Logger } from "../src/connection/types";

type Handler = (payload: unknown) => void;

/** In-memory stand-in for the TikTok connection, driven by the test. */
export class FakeConnection implements LiveConnection {
  isConnected = false;
  live = true;
  connectError: Error | undefined;
  /** Order of calls, to assert "listeners before connect()". */
  readonly calls: string[] = [];
  private readonly handlers = new Map<LiveEventName, Handler[]>();
  private liveResolver: (() => void) | undefined;

  on(event: LiveEventName, handler: Handler): void {
    this.calls.push(`on:${event}`);
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }

  removeAllListeners(): void {
    this.calls.push("removeAllListeners");
    this.handlers.clear();
  }

  connect(): Promise<unknown> {
    this.calls.push("connect");
    if (this.connectError) {
      return Promise.reject(this.connectError);
    }
    this.isConnected = true;
    this.emit("connected", {});
    return Promise.resolve({});
  }

  disconnect(): Promise<void> {
    this.calls.push("disconnect");
    this.isConnected = false;
    return Promise.resolve();
  }

  fetchIsLive(): Promise<boolean> {
    this.calls.push("fetchIsLive");
    return Promise.resolve(this.live);
  }

  waitUntilLive(_seconds: number, signal: AbortSignal): Promise<void> {
    this.calls.push("waitUntilLive");
    return new Promise((resolve, reject) => {
      this.liveResolver = resolve;
      signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    });
  }

  /** Lets a pending `waitUntilLive` resolve. */
  goLive(): void {
    this.liveResolver?.();
  }

  emit(event: LiveEventName, payload: unknown = {}): void {
    for (const handler of this.handlers.get(event) ?? []) {
      handler(payload);
    }
  }

  listenerCount(event: LiveEventName): number {
    return this.handlers.get(event)?.length ?? 0;
  }
}

export function createLogger() {
  return {
    debug: vi.fn<(message: string) => void>(),
    info: vi.fn<(message: string) => void>(),
    warn: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  } satisfies Logger;
}

/** Wire-shaped (modern protobuf) payload builders. */
export const payloads = {
  chat: (content: string, user: Record<string, unknown> | undefined = defaultUser) => ({
    content,
    user,
  }),
  gift: (overrides: Record<string, unknown> = {}) => ({
    giftId: "5655",
    groupId: "g1",
    repeatCount: 1,
    repeatEnd: 0,
    user: defaultUser,
    gift: { name: "Rose", diamondCount: 1, type: 1 },
    ...overrides,
  }),
};

export const defaultUser = {
  id: "7000000000000000001",
  displayId: "viewer_one",
  nickname: "Viewer One",
};
