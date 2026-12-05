import { describe, expect, it } from "vitest";
import { DEFAULT_BACKOFF, backoffDelay } from "../src/connection/backoff";

describe("backoffDelay", () => {
  it("grows exponentially: the ceiling doubles each attempt", () => {
    const max = () => 0.999999;
    const delays = [0, 1, 2, 3].map((n) => backoffDelay(n, DEFAULT_BACKOFF, max));
    expect(delays[1]).toBeGreaterThan(delays[0] ?? 0);
    expect(delays[2]).toBeGreaterThan(delays[1] ?? 0);
    expect(delays[3]).toBeGreaterThan(delays[2] ?? 0);
  });

  it("applies jitter between half the ceiling and the ceiling", () => {
    expect(backoffDelay(0, DEFAULT_BACKOFF, () => 0)).toBe(1_000);
    expect(backoffDelay(0, DEFAULT_BACKOFF, () => 0.5)).toBe(1_500);
    expect(backoffDelay(0, DEFAULT_BACKOFF, () => 0.999999)).toBe(1_999);
  });

  it("never exceeds the cap, even for absurd attempt numbers", () => {
    for (const attempt of [10, 50, 1000]) {
      expect(backoffDelay(attempt, DEFAULT_BACKOFF, () => 0.999999)).toBeLessThanOrEqual(
        DEFAULT_BACKOFF.maxMs,
      );
    }
  });

  it("never returns a near-zero delay", () => {
    expect(backoffDelay(5, DEFAULT_BACKOFF, () => 0)).toBeGreaterThanOrEqual(
      DEFAULT_BACKOFF.baseMs / 2,
    );
  });
});
