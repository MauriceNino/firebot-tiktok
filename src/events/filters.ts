import firebot, { type EventFilter } from "@crowbartools/firebot-types";
import { ROLE_META_KEYS, VIEWER_ROLES, ViewerRole, type ViewerRoleValue } from "../mapping/viewer";
import { EVENT_SOURCE_ID, EventId, MetaKey, VIEWER_EVENTS } from "./ids";

const giftEvents = [EventId.gift, EventId.giftStreak].map((eventId) => ({
  eventSourceId: EVENT_SOURCE_ID,
  eventId,
}));

const userEvents = VIEWER_EVENTS.map((eventId) => ({ eventSourceId: EVENT_SOURCE_ID, eventId }));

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

const on = (...eventIds: string[]) =>
  eventIds.map((eventId) => ({ eventSourceId: EVENT_SOURCE_ID, eventId }));

export const usernameFilter = (): EventFilter =>
  firebot.factories.eventFilters.createTextFilter({
    id: `${EVENT_SOURCE_ID}:username`,
    name: "TikTok Username",
    description: "Filter by the TikTok username (unique id) of the viewer, without the @.",
    events: userEvents,
    eventMetaKey: MetaKey.username,
    caseInsensitive: true,
  });

export const displayNameFilter = (): EventFilter =>
  firebot.factories.eventFilters.createTextFilter({
    id: `${EVENT_SOURCE_ID}:display-name`,
    name: "TikTok Display Name",
    description: "Filter by the TikTok display name (nickname) of the viewer.",
    events: userEvents,
    eventMetaKey: MetaKey.displayName,
    caseInsensitive: true,
  });

export const messageFilter = (): EventFilter =>
  firebot.factories.eventFilters.createTextFilter({
    id: `${EVENT_SOURCE_ID}:message`,
    name: "TikTok Message Text",
    description:
      'Filter by the text of a TikTok chat message (or question, pinned or deleted message), e.g. "starts with !hello".',
    events: on(
      EventId.chatMessage,
      EventId.question,
      EventId.messagePinned,
      EventId.messageDeleted,
    ),
    eventMetaKey: MetaKey.message,
    caseInsensitive: true,
  });

export const likeCountFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:like-count`,
    name: "TikTok Like Count",
    description: "Filter by how many likes a TikTok like update contains.",
    events: on(EventId.like),
    eventMetaKey: MetaKey.likeCount,
  });

export const totalLikeCountFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:total-like-count`,
    name: "TikTok Total Like Count",
    description:
      "Filter by the stream's total like count, e.g. only above 10000 (matches every update past it).",
    events: on(EventId.like),
    eventMetaKey: MetaKey.totalLikeCount,
  });

export const viewerCountFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:viewer-count`,
    name: "TikTok Viewer Count",
    description: "Filter by the current TikTok viewer count.",
    events: on(EventId.viewerCount),
    eventMetaKey: MetaKey.viewerCount,
  });

export const fanClubLevelFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:fan-club-level`,
    name: "TikTok Fan Club Level",
    description: "Filter by the viewer's fan club (team) level; 0 if not a member.",
    events: userEvents,
    eventMetaKey: MetaKey.fanClubLevel,
  });

export const gifterLevelFilter = (): EventFilter =>
  firebot.factories.eventFilters.createNumberFilter({
    id: `${EVENT_SOURCE_ID}:gifter-level`,
    name: "TikTok Gifter Level",
    description: "Filter by the viewer's TikTok gifter level; 0 if unknown.",
    events: userEvents,
    eventMetaKey: MetaKey.gifterLevel,
  });

/** Everything the plugin registers, in the order Firebot lists them. */
export const tiktokFilters = [
  giftDiamondsFilter,
  giftCountFilter,
  giftNameFilter,
  viewerRoleFilter,
  usernameFilter,
  displayNameFilter,
  messageFilter,
  likeCountFilter,
  totalLikeCountFilter,
  viewerCountFilter,
  fanClubLevelFilter,
  gifterLevelFilter,
];
