import firebot, { type EventFilter } from "@crowbartools/firebot-types";
import { EVENT_SOURCE_ID, EventId, MetaKey } from "./ids";

const giftEvents = [EventId.gift, EventId.giftStreak].map((eventId) => ({
  eventSourceId: EVENT_SOURCE_ID,
  eventId,
}));

/** Lets users react only to gifts above (or below) a diamond value. */
export const giftDiamondsFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:gift-diamonds`,
    name: "TikTok Gift Diamonds",
    description: "Filter by the total diamond value of a TikTok gift.",
    events: giftEvents,
    eventMetaKey: MetaKey.diamonds,
  });

export const giftCountFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:gift-count`,
    name: "TikTok Gift Count",
    description:
      "Filter by how many gifts were sent (final count on Gift, running count on Gift Streak Update).",
    events: giftEvents,
    eventMetaKey: MetaKey.giftCount,
  });

export const giftNameFilter = (): EventFilter =>
  firebot.factories.eventFilters.createTextFilter({
    id: `${EVENT_SOURCE_ID}:gift-name`,
    name: "TikTok Gift Name",
    description: 'Filter by the name of a TikTok gift, e.g. only react to "Rose".',
    events: giftEvents,
    eventMetaKey: MetaKey.giftName,
    caseInsensitive: true,
  });
