import firebot, { type ReplaceVariable } from "@crowbartools/firebot-types";
import { EventId, type EventIdValue, MetaKey, fullEventId } from "../events/ids";

interface VariableSpec {
  handle: string;
  description: string;
  metaKey: string;
  type: "text" | "number" | "bool";
  events: readonly EventIdValue[];
}

const USER_EVENTS = [
  EventId.chatMessage,
  EventId.gift,
  EventId.giftStreak,
  EventId.follow,
  EventId.share,
  EventId.like,
  EventId.memberJoin,
] as const;

const specs: readonly VariableSpec[] = [
  {
    handle: "tiktokUsername",
    description: "The TikTok username (unique id) of the viewer who triggered the event.",
    metaKey: MetaKey.username,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokDisplayName",
    description: "The TikTok display name (nickname) of the viewer who triggered the event.",
    metaKey: MetaKey.displayName,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokDisplayNameHtml",
    description:
      "The display name with HTML special characters escaped. Use this, not $tiktokDisplayName, inside HTML (overlays, custom HTML).",
    metaKey: MetaKey.displayNameHtml,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokUserId",
    description: "The numeric TikTok user id of the viewer, as text.",
    metaKey: MetaKey.userId,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokProfilePictureUrl",
    description:
      "An https URL of the viewer's TikTok profile picture, or empty if TikTok did not send one.",
    metaKey: MetaKey.profilePictureUrl,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokRoles",
    description:
      'The viewer\'s roles in this stream, comma separated, from: broadcaster, moderator, subscriber, fan club member, friend, follower. Example: "moderator, follower".',
    metaKey: MetaKey.roles,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokBadges",
    description:
      'The viewer\'s TikTok badges, comma separated, e.g. "Subscriber, Level 12, Fan club 5".',
    metaKey: MetaKey.badges,
    type: "text",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsBroadcaster",
    description: "true if the viewer is the streamer.",
    metaKey: MetaKey.isBroadcaster,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsModerator",
    description: "true if the viewer is a moderator of the stream.",
    metaKey: MetaKey.isModerator,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsSubscriber",
    description: "true if the viewer subscribes to the streamer.",
    metaKey: MetaKey.isSubscriber,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsFanClubMember",
    description: "true if the viewer is in the streamer's fan club (team).",
    metaKey: MetaKey.isFanClubMember,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsFriend",
    description: "true if the viewer and the streamer follow each other.",
    metaKey: MetaKey.isFriend,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokIsFollower",
    description: "true if the viewer follows the streamer.",
    metaKey: MetaKey.isFollower,
    type: "bool",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokFanClubLevel",
    description: "The viewer's fan club (team) level in this stream, 0 if not a member.",
    metaKey: MetaKey.fanClubLevel,
    type: "number",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokGifterLevel",
    description: "The viewer's TikTok gifter level, 0 if unknown.",
    metaKey: MetaKey.gifterLevel,
    type: "number",
    events: USER_EVENTS,
  },
  {
    handle: "tiktokMessage",
    description:
      "The chat message as plain text (control characters removed, length capped). Viewer-supplied and NOT HTML-escaped: for HTML use $tiktokMessageHtml.",
    metaKey: MetaKey.message,
    type: "text",
    events: [EventId.chatMessage],
  },
  {
    handle: "tiktokMessageHtml",
    description:
      "The chat message with HTML special characters escaped (& < > \" ' `). Safe to place inside HTML such as an overlay.",
    metaKey: MetaKey.messageHtml,
    type: "text",
    events: [EventId.chatMessage],
  },
  {
    handle: "tiktokGiftName",
    description: "The name of the gift.",
    metaKey: MetaKey.giftName,
    type: "text",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokGiftId",
    description:
      "The numeric TikTok id of the gift, as text. Stable across languages, unlike the name.",
    metaKey: MetaKey.giftId,
    type: "text",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokGiftImageUrl",
    description: "An https URL of the gift's picture, or empty if TikTok did not send one.",
    metaKey: MetaKey.giftImageUrl,
    type: "text",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokGiftCount",
    description:
      "How many of the gift were sent: the final count on Gift, the running count on Gift Streak Update.",
    metaKey: MetaKey.giftCount,
    type: "number",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokDiamondsPerGift",
    description: "The diamond value of a single gift.",
    metaKey: MetaKey.diamondsPerGift,
    type: "number",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokDiamonds",
    description: "The total diamond value of the gift event (value per gift x count).",
    metaKey: MetaKey.diamonds,
    type: "number",
    events: [EventId.gift, EventId.giftStreak],
  },
  {
    handle: "tiktokLikeCount",
    description: "How many likes this update contains.",
    metaKey: MetaKey.likeCount,
    type: "number",
    events: [EventId.like],
  },
  {
    handle: "tiktokTotalLikeCount",
    description: "The stream's total like count reported by TikTok.",
    metaKey: MetaKey.totalLikeCount,
    type: "number",
    events: [EventId.like],
  },
  {
    handle: "tiktokViewerCount",
    description: "The current viewer count reported by TikTok.",
    metaKey: MetaKey.viewerCount,
    type: "number",
    events: [EventId.viewerCount],
  },
  {
    handle: "tiktokStreamerUsername",
    description: "The TikTok username of the stream the plugin is connected to.",
    metaKey: MetaKey.streamerUsername,
    type: "text",
    events: [EventId.connected, EventId.disconnected, EventId.streamEnd],
  },
  {
    handle: "tiktokDisconnectReason",
    description: "Why the connection was lost.",
    metaKey: MetaKey.disconnectReason,
    type: "text",
    events: [EventId.disconnected],
  },
];

/**
 * Factories (not plain objects) so `firebot.factories` is only touched once the
 * plugin is registered. Each variable is only offered for the `tiktok` events
 * that actually carry its value.
 */
export const tiktokVariables: Array<() => ReplaceVariable> = specs.map(
  (spec) => () =>
    firebot.factories.variables.createEventDataVariable({
      handle: spec.handle,
      description: spec.description,
      events: spec.events.map(fullEventId),
      eventMetaKey: spec.metaKey,
      type: spec.type,
    }),
);
