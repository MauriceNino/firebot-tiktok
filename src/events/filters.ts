import firebot, { type EventFilter } from "@crowbartools/firebot-types";
import { ROLE_META_KEYS, VIEWER_ROLES, ViewerRole, type ViewerRoleValue } from "../mapping/viewer";
import { EVENT_SOURCE_ID, EventId, MetaKey } from "./ids";

const giftEvents = [EventId.gift, EventId.giftStreak].map((eventId) => ({
  eventSourceId: EVENT_SOURCE_ID,
  eventId,
}));

const userEvents = [
  EventId.chatMessage,
  EventId.gift,
  EventId.giftStreak,
  EventId.follow,
  EventId.share,
  EventId.like,
  EventId.memberJoin,
].map((eventId) => ({ eventSourceId: EVENT_SOURCE_ID, eventId }));

const roleDisplay: Record<ViewerRoleValue, string> = {
  [ViewerRole.broadcaster]: "Broadcaster",
  [ViewerRole.moderator]: "Moderator",
  [ViewerRole.subscriber]: "Subscriber",
  [ViewerRole.fanClubMember]: "Fan club member",
  [ViewerRole.friend]: "Friend (follows each other)",
  [ViewerRole.follower]: "Follower",
};

const isRole = (value: unknown): value is ViewerRoleValue =>
  typeof value === "string" && Object.hasOwn(ROLE_META_KEYS, value);

/** "Viewer has / doesn't have role X". Written by hand so it checks a boolean flag. */
export const viewerRoleFilter = (): EventFilter => ({
  id: `${EVENT_SOURCE_ID}:viewer-role`,
  name: "TikTok Viewer Role",
  description: "Filter by a role the TikTok viewer has, e.g. only moderators or only followers.",
  events: userEvents,
  comparisonTypes: ["is", "is not"],
  valueType: "preset",
  presetValues: () =>
    VIEWER_ROLES.map((value) => ({
      value,
      display: roleDisplay[value],
    })),
  valueIsStillValid: (settings) => isRole(settings.value),
  getSelectedValueDisplay: (settings) =>
    isRole(settings.value) ? roleDisplay[settings.value] : "Unknown role",
  predicate: (settings, eventData) => {
    if (!isRole(settings.value)) {
      return false;
    }
    const hasRole = eventData.eventMeta[ROLE_META_KEYS[settings.value]] === true;
    return settings.comparisonType === "is not" ? !hasRole : hasRole;
  },
});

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
