import type { EventDefinition, EventSource } from "@crowbartools/firebot-types";
import { escapeHtml } from "../mapping/text";
import { EVENT_SOURCE_ID, EventId, MetaKey } from "./ids";

type FeedData = Record<string, unknown>;

/**
 * Activity feed text is built from viewer-controlled strings, so every value is
 * HTML-escaped here regardless of how the feed renders it.
 */
function text(data: FeedData, key: string, fallback = ""): string {
  const value = data[key];
  const plain =
    typeof value === "string"
      ? value
      : typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : fallback;
  return escapeHtml(plain);
}

function who(data: FeedData): string {
  return `**${text(data, MetaKey.displayName, text(data, MetaKey.username, "Someone"))}**`;
}

const sampleUser = {
  [MetaKey.username]: "example_viewer",
  [MetaKey.userId]: "7000000000000000000",
  [MetaKey.displayName]: "Example Viewer",
  [MetaKey.displayNameHtml]: "Example Viewer",
  [MetaKey.profilePictureUrl]: "",
  [MetaKey.roles]: "follower",
  [MetaKey.badges]: "Level 12",
  [MetaKey.isBroadcaster]: false,
  [MetaKey.isModerator]: false,
  [MetaKey.isSubscriber]: false,
  [MetaKey.isFanClubMember]: false,
  [MetaKey.isFriend]: false,
  [MetaKey.isFollower]: true,
  [MetaKey.fanClubLevel]: 0,
  [MetaKey.gifterLevel]: 12,
};

const events: EventDefinition[] = [
  {
    id: EventId.chatMessage,
    name: "Chat Message",
    description: "When someone sends a message in the TikTok LIVE chat.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.message]: "Hello from TikTok!",
      [MetaKey.messageHtml]: "Hello from TikTok!",
    },
    activityFeed: {
      icon: "fad fa-comment",
      getMessage: (d) => `${who(d)}: ${text(d, MetaKey.message)}`,
    },
  },
  {
    id: EventId.gift,
    name: "Gift",
    description:
      "When someone sends a gift. Gift streaks fire once, when the streak ends, with the final count.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.giftName]: "Rose",
      [MetaKey.giftId]: "5655",
      [MetaKey.giftImageUrl]: "",
      [MetaKey.giftCount]: 5,
      [MetaKey.diamondsPerGift]: 1,
      [MetaKey.diamonds]: 5,
    },
    activityFeed: {
      icon: "fad fa-gift",
      getMessage: (d) =>
        `${who(d)} sent ${text(d, MetaKey.giftCount, "1")}x ${text(d, MetaKey.giftName, "a gift")} (${text(d, MetaKey.diamonds, "0")} diamonds)`,
    },
  },
  {
    id: EventId.giftStreak,
    name: "Gift Streak Update",
    description:
      "While a viewer keeps sending a streakable gift: fires on every update with the running count. The Gift event still fires once at the end with the final count; use whichever fits.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.giftName]: "Rose",
      [MetaKey.giftId]: "5655",
      [MetaKey.giftImageUrl]: "",
      [MetaKey.giftCount]: 3,
      [MetaKey.diamondsPerGift]: 1,
      [MetaKey.diamonds]: 3,
    },
    activityFeed: {
      icon: "fad fa-gifts",
      getMessage: (d) =>
        `${who(d)} is sending ${text(d, MetaKey.giftName, "a gift")} (${text(d, MetaKey.giftCount, "1")}x so far)`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.follow,
    name: "Follow",
    description: "When someone follows the streamer.",
    manualMetadata: sampleUser,
    activityFeed: { icon: "fad fa-user-plus", getMessage: (d) => `${who(d)} followed` },
  },
  {
    id: EventId.share,
    name: "Share",
    description: "When someone shares the stream.",
    manualMetadata: sampleUser,
    activityFeed: { icon: "fad fa-share", getMessage: (d) => `${who(d)} shared the stream` },
  },
  {
    id: EventId.like,
    name: "Like",
    description:
      "When someone likes the stream. TikTok batches likes and may omit updates on busy streams.",
    manualMetadata: { ...sampleUser, [MetaKey.likeCount]: 3, [MetaKey.totalLikeCount]: 1234 },
    activityFeed: {
      icon: "fad fa-heart",
      getMessage: (d) => `${who(d)} liked the stream (${text(d, MetaKey.likeCount, "1")}x)`,
    },
  },
  {
    id: EventId.memberJoin,
    name: "Viewer Joined",
    description: "When a viewer joins the stream.",
    manualMetadata: sampleUser,
    activityFeed: {
      icon: "fad fa-sign-in",
      getMessage: (d) => `${who(d)} joined`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.viewerCount,
    name: "Viewer Count Update",
    description: "When TikTok reports a new current viewer count.",
    manualMetadata: { [MetaKey.viewerCount]: 42 },
    activityFeed: {
      icon: "fad fa-eye",
      getMessage: (d) => `${text(d, MetaKey.viewerCount, "0")} viewers`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.streamEnd,
    name: "Stream Ended",
    description: "When the TikTok LIVE stream ends.",
    manualMetadata: { [MetaKey.streamerUsername]: "example_streamer" },
    activityFeed: {
      icon: "fad fa-stop-circle",
      getMessage: (d) => `TikTok stream of @${text(d, MetaKey.streamerUsername)} ended`,
    },
  },
  {
    id: EventId.connected,
    name: "Connected",
    description: "When the plugin connects to a TikTok LIVE stream.",
    manualMetadata: { [MetaKey.streamerUsername]: "example_streamer" },
    activityFeed: {
      icon: "fad fa-plug",
      getMessage: (d) => `Connected to TikTok LIVE of @${text(d, MetaKey.streamerUsername)}`,
    },
  },
  {
    id: EventId.disconnected,
    name: "Disconnected",
    description: "When the connection to the TikTok LIVE stream is lost.",
    manualMetadata: {
      [MetaKey.streamerUsername]: "example_streamer",
      [MetaKey.disconnectReason]: "example",
    },
    activityFeed: {
      icon: "fad fa-unlink",
      getMessage: (d) =>
        `Disconnected from TikTok LIVE of @${text(d, MetaKey.streamerUsername)} (${text(d, MetaKey.disconnectReason)})`,
    },
  },
];

export const tiktokEventSource: EventSource = {
  id: EVENT_SOURCE_ID,
  name: "TikTok LIVE",
  description: "Chat and events from a TikTok LIVE stream.",
  events,
};
