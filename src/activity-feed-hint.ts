import type { Logger } from "./connection/types";
import { EventId, fullEventId } from "./events/ids";
import type { ServiceNotification } from "./service";

/**
 * Events we suggest enabling in Firebot's activity feed. Firebot keeps its
 * default list of feed events in core and plugins can't add to it, so the best
 * we can do is tell the user once.
 */
export const RECOMMENDED_FEED_EVENTS = [
  { id: fullEventId(EventId.gift), name: "Gift" },
  { id: fullEventId(EventId.follow), name: "Follow" },
] as const;

/** Plugin storage key that remembers the hint was shown. */
export const FEED_HINT_STORAGE_KEY = "activity-feed-hint";

export interface ActivityFeedHintDeps {
  /** Firebot's `AllowedActivityEvents` setting. */
  getAllowedEvents: () => readonly string[] | null | undefined;
  getJson: <T>(key: string) => Promise<T | null>;
  setJson: (key: string, value: unknown) => Promise<void>;
  notify: (notification: ServiceNotification) => void;
  logger: Logger;
}

/**
 * Shows a single notification when the recommended TikTok events are missing
 * from the activity feed. Never throws; returns whether a notification was shown.
 */
export async function maybeShowActivityFeedHint(deps: ActivityFeedHintDeps): Promise<boolean> {
  try {
    if ((await deps.getJson<{ shown?: boolean }>(FEED_HINT_STORAGE_KEY))?.shown) {
      return false;
    }

    const allowed = deps.getAllowedEvents() ?? [];
    const missing = RECOMMENDED_FEED_EVENTS.filter((event) => !allowed.includes(event.id));
    if (missing.length === 0) {
      // Already set up; no need to check again.
      await deps.setJson(FEED_HINT_STORAGE_KEY, { shown: true });
      return false;
    }

    const names = missing.map((event) => `"${event.name} (TikTok LIVE)"`).join(" and ");
    const one = missing.length === 1;
    deps.notify({
      title: "TikTok LIVE: show gifts and follows in the activity feed",
      message: `TikTok events don't appear in Firebot's activity feed until you turn them on. To show ${one ? "this event" : "these events"}, go to Settings → Dashboard → Activity Feed Events → Edit Events and enable ${names}.`,
      type: "info",
    });
    await deps.setJson(FEED_HINT_STORAGE_KEY, { shown: true });
    return true;
  } catch (error) {
    deps.logger.warn(
      `Could not check the activity feed settings: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}
