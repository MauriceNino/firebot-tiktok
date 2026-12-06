import { describe, expect, it, vi } from "vitest";
import {
  FEED_HINT_STORAGE_KEY,
  maybeShowActivityFeedHint,
  type ActivityFeedHintDeps,
} from "../src/activity-feed-hint";

function setup(allowed: readonly string[] | null, stored: unknown = null) {
  const store = new Map<string, unknown>();
  if (stored !== null) {
    store.set(FEED_HINT_STORAGE_KEY, stored);
  }
  type Log = (message: string) => void;
  const deps = {
    getAllowedEvents: vi.fn<() => readonly string[] | null>(() => allowed),
    getJson: vi.fn<(key: string) => Promise<never>>(
      async (key) => (store.get(key) ?? null) as never,
    ),
    setJson: vi.fn<(key: string, value: unknown) => Promise<void>>(async (key, value) => {
      store.set(key, value);
    }),
    notify: vi.fn<ActivityFeedHintDeps["notify"]>(),
    logger: {
      debug: vi.fn<Log>(),
      info: vi.fn<Log>(),
      warn: vi.fn<Log>(),
      error: vi.fn<Log>(),
    },
  } satisfies ActivityFeedHintDeps;
  return { deps, store };
}

describe("maybeShowActivityFeedHint", () => {
  it("notifies once when gift and follow are missing", async () => {
    const { deps, store } = setup(["twitch:follow"]);

    expect(await maybeShowActivityFeedHint(deps)).toBe(true);
    expect(deps.notify).toHaveBeenCalledTimes(1);
    const { message, type } = deps.notify.mock.calls[0]![0];
    expect(type).toBe("info");
    expect(message).toContain('"Gift (TikTok LIVE)" and "Follow (TikTok LIVE)"');
    expect(message).toContain("Settings → Dashboard → Activity Feed Events");
    expect(store.get(FEED_HINT_STORAGE_KEY)).toEqual({ shown: true });

    expect(await maybeShowActivityFeedHint(deps)).toBe(false);
    expect(deps.notify).toHaveBeenCalledTimes(1);
  });

  it("only names the missing event", async () => {
    const { deps } = setup(["tiktok:gift"]);

    await maybeShowActivityFeedHint(deps);
    const { message } = deps.notify.mock.calls[0]![0];
    expect(message).toContain('"Follow (TikTok LIVE)"');
    expect(message).not.toContain("Gift (TikTok LIVE)");
  });

  it("stays quiet and remembers when both are already enabled", async () => {
    const { deps, store } = setup(["tiktok:gift", "tiktok:follow"]);

    expect(await maybeShowActivityFeedHint(deps)).toBe(false);
    expect(deps.notify).not.toHaveBeenCalled();
    expect(store.get(FEED_HINT_STORAGE_KEY)).toEqual({ shown: true });
  });

  it("does not notify again after it was shown before", async () => {
    const { deps } = setup([], { shown: true });

    expect(await maybeShowActivityFeedHint(deps)).toBe(false);
    expect(deps.getAllowedEvents).not.toHaveBeenCalled();
    expect(deps.notify).not.toHaveBeenCalled();
  });

  it("treats a missing setting as nothing enabled", async () => {
    const { deps } = setup(null);

    expect(await maybeShowActivityFeedHint(deps)).toBe(true);
  });

  it("logs instead of throwing when storage fails", async () => {
    const { deps } = setup([]);
    deps.getJson.mockRejectedValueOnce(new Error("disk full"));

    expect(await maybeShowActivityFeedHint(deps)).toBe(false);
    expect(deps.notify).not.toHaveBeenCalled();
    expect(deps.logger.warn).toHaveBeenCalledWith(expect.stringContaining("disk full"));
  });
});
