import { EventId } from "../events/ids";
import { type GiftUpdate, type MappedEvent, mapGift } from "./events";

/**
 * Fallback if TikTok never sends the closing update of a streak (dropped
 * message, disconnect). The streak is then emitted once it has been idle this
 * long, so a gift is never silently lost.
 */
export const DEFAULT_STREAK_IDLE_MS = 10_000;
/** Bounds for the user-configurable idle timeout. */
export const MIN_STREAK_IDLE_MS = 1_000;
export const MAX_STREAK_IDLE_MS = 120_000;

/** Turns a user-entered number of seconds into a safe idle timeout. */
export function streakIdleMsFromSeconds(seconds: unknown): number {
  const n = typeof seconds === "number" ? seconds : Number(seconds);
  if (!Number.isFinite(n) || (typeof seconds === "string" && seconds.trim() === "")) {
    return DEFAULT_STREAK_IDLE_MS;
  }
  return Math.min(MAX_STREAK_IDLE_MS, Math.max(MIN_STREAK_IDLE_MS, Math.round(n * 1000)));
}

interface PendingStreak {
  latest: GiftUpdate;
  maxCount: number;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Collapses TikTok's cumulative streak updates into a single gift event.
 *
 * - Non-streakable gifts are emitted immediately.
 * - Streakable gifts are held until the streak ends (`repeatEnd`), then emitted
 *   once as `gift` with the final cumulative count. Every in-progress update is
 *   additionally emitted as `gift-streak` (running count) for users who want to
 *   react while the streak is going.
 * - A streak that goes idle, or is flushed on disconnect/stream end, is emitted
 *   with the highest count seen.
 */
export class GiftStreakTracker {
  private readonly pending = new Map<string, PendingStreak>();

  constructor(
    private readonly emit: (event: MappedEvent) => void,
    private idleMs: number = DEFAULT_STREAK_IDLE_MS,
  ) {}

  /** Applies to updates from now on; running timers keep their deadline. */
  setIdleMs(idleMs: number): void {
    this.idleMs = idleMs;
  }

  handle(update: GiftUpdate): void {
    if (!update.streakable) {
      this.emit(mapGift(update, update.repeatCount));
      return;
    }

    // `repeatCount` is cumulative, so one streak is identified by sender+gift.
    const key = `${update.userId}:${update.giftId}`;
    const existing = this.pending.get(key);
    if (existing) {
      clearTimeout(existing.timer);
    }
    const maxCount = Math.max(existing?.maxCount ?? 0, update.repeatCount);

    if (update.repeatEnd) {
      this.pending.delete(key);
      this.emit(mapGift(update, maxCount));
      return;
    }

    this.emit(mapGift(update, update.repeatCount, EventId.giftStreak));
    this.pending.set(key, {
      latest: update,
      maxCount,
      timer: setTimeout(() => this.flushKey(key), this.idleMs),
    });
  }

  /** Emits every open streak (connection lost, stream ended). */
  flushAll(): void {
    for (const key of this.pending.keys()) {
      this.flushKey(key);
    }
  }

  /** Drops open streaks without emitting (plugin unload). */
  clear(): void {
    for (const streak of this.pending.values()) {
      clearTimeout(streak.timer);
    }
    this.pending.clear();
  }

  get openStreaks(): number {
    return this.pending.size;
  }

  private flushKey(key: string): void {
    const streak = this.pending.get(key);
    if (!streak) {
      return;
    }
    clearTimeout(streak.timer);
    this.pending.delete(key);
    this.emit(mapGift(streak.latest, streak.maxCount));
  }
}
