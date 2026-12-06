import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventId, MetaKey } from "../src/events/ids";
import { type MappedEvent, parseGiftUpdate } from "../src/mapping/events";
import { GiftStreakTracker, streakIdleMsFromSeconds } from "../src/mapping/gift-streaks";
import { payloads } from "./helpers";

const IDLE_MS = 10_000;

function setup() {
  /** Final `gift` events. */
  const emitted: MappedEvent[] = [];
  /** In-progress `gift-streak` updates. */
  const progress: MappedEvent[] = [];
  const tracker = new GiftStreakTracker(
    (e) => (e.eventId === EventId.giftStreak ? progress : emitted).push(e),
    IDLE_MS,
  );
  const send = (overrides: Record<string, unknown> = {}) =>
    tracker.handle(parseGiftUpdate(payloads.gift(overrides)));
  return { emitted, progress, tracker, send };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("GiftStreakTracker", () => {
  it("emits non-streakable gifts immediately with count and diamonds", () => {
    const { emitted, send } = setup();
    send({ gift: { name: "Galaxy", diamondCount: 1000, type: 2 }, repeatCount: 1 });
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.meta).toMatchObject({
      [MetaKey.giftName]: "Galaxy",
      [MetaKey.giftCount]: 1,
      [MetaKey.diamondsPerGift]: 1000,
      [MetaKey.diamonds]: 1000,
    });
  });

  it("holds a streak and emits once at repeatEnd with the final cumulative count", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 1 });
    send({ repeatCount: 2 });
    send({ repeatCount: 5 });
    expect(emitted).toHaveLength(0);

    send({ repeatCount: 5, repeatEnd: 1 });
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.meta).toMatchObject({
      [MetaKey.giftCount]: 5,
      [MetaKey.diamonds]: 5,
    });
  });

  it("does not sum cumulative counts (1+2+5 must not become 8)", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 1 });
    send({ repeatCount: 2 });
    send({ repeatCount: 5, repeatEnd: 1 });
    expect(emitted[0]?.meta[MetaKey.giftCount]).toBe(5);
  });

  it("multiplies diamonds per gift by the streak count", () => {
    const { emitted, send } = setup();
    send({ gift: { name: "Heart", diamondCount: 5, type: 1 }, repeatCount: 4, repeatEnd: 1 });
    expect(emitted[0]?.meta[MetaKey.diamonds]).toBe(20);
  });

  it("emits a lone closing update that had no earlier updates", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 3, repeatEnd: 1 });
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.meta[MetaKey.giftCount]).toBe(3);
  });

  it("tracks streaks from different senders independently", () => {
    const { emitted, send } = setup();
    send({ user: { id: "1", displayId: "a" }, repeatCount: 2 });
    send({ user: { id: "2", displayId: "b" }, repeatCount: 9 });
    send({ user: { id: "1", displayId: "a" }, repeatCount: 3, repeatEnd: 1 });
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.meta[MetaKey.username]).toBe("a");
    expect(emitted[0]?.meta[MetaKey.giftCount]).toBe(3);
  });

  it("emits an abandoned streak after the idle timeout with the highest count", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 4 });
    vi.advanceTimersByTime(IDLE_MS - 1);
    expect(emitted).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.meta[MetaKey.giftCount]).toBe(4);
  });

  it("restarts the idle timer on every update", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 1 });
    vi.advanceTimersByTime(IDLE_MS - 1);
    send({ repeatCount: 2 });
    vi.advanceTimersByTime(IDLE_MS - 1);
    expect(emitted).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(emitted).toHaveLength(1);
  });

  it("never emits twice for the same streak", () => {
    const { emitted, send } = setup();
    send({ repeatCount: 2 });
    send({ repeatCount: 2, repeatEnd: 1 });
    vi.advanceTimersByTime(IDLE_MS * 3);
    expect(emitted).toHaveLength(1);
  });

  it("flushAll emits every open streak", () => {
    const { emitted, tracker, send } = setup();
    send({ user: { id: "1" }, repeatCount: 2 });
    send({ user: { id: "2" }, repeatCount: 6 });
    tracker.flushAll();
    expect(emitted.map((e) => e.meta[MetaKey.giftCount])).toEqual([2, 6]);
    expect(tracker.openStreaks).toBe(0);
  });

  it("also emits a gift-streak update for every in-progress update (running count)", () => {
    const { emitted, progress, send } = setup();
    send({ repeatCount: 1 });
    send({ repeatCount: 2 });
    send({ repeatCount: 5 });
    expect(progress.map((e) => e.meta[MetaKey.giftCount])).toEqual([1, 2, 5]);
    expect(progress.map((e) => e.meta[MetaKey.diamonds])).toEqual([1, 2, 5]);
    expect(emitted).toHaveLength(0);

    send({ repeatCount: 5, repeatEnd: 1 });
    expect(progress).toHaveLength(3); // the closing update is the final gift, not progress
    expect(emitted).toHaveLength(1);
  });

  it("emits no gift-streak updates for non-streakable gifts", () => {
    const { emitted, progress, send } = setup();
    send({ gift: { name: "Galaxy", diamondCount: 1000, type: 2 } });
    expect(progress).toHaveLength(0);
    expect(emitted).toHaveLength(1);
  });

  it("does not emit a progress update when an idle streak is flushed", () => {
    const { progress, send } = setup();
    send({ repeatCount: 2 });
    vi.advanceTimersByTime(IDLE_MS);
    expect(progress).toHaveLength(1);
  });

  it("clear drops open streaks without emitting and cancels timers", () => {
    const { emitted, tracker, send } = setup();
    send({ repeatCount: 2 });
    tracker.clear();
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(emitted).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("streakIdleMsFromSeconds", () => {
  it.each([
    [10, 10_000],
    [2.5, 2_500],
    [0, 1_000],
    [-5, 1_000],
    [9999, 120_000],
    ["15", 15_000],
    ["", 10_000],
    [undefined, 10_000],
    [Number.NaN, 10_000],
  ])("%j -> %j ms", (input, expected) => {
    expect(streakIdleMsFromSeconds(input)).toBe(expected);
  });
});
