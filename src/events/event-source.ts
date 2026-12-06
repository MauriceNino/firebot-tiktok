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

const samplePoll = {
  [MetaKey.pollId]: "7000000000000000000",
  [MetaKey.pollTitle]: "Next game?",
  [MetaKey.pollOptions]: "Yes: 12, No: 5",
  [MetaKey.pollTotalVotes]: 17,
  [MetaKey.pollWinner]: "Yes",
};

const sampleBattle = {
  [MetaKey.battleId]: "7000000000000000000",
  [MetaKey.battleOpponents]: "Other Streamer",
  [MetaKey.battleScore]: 1200,
  [MetaKey.battleOpponentScore]: 800,
  [MetaKey.battleResult]: "",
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
      [MetaKey.messageId]: "7000000000000000000",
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
  {
    id: EventId.subscribe,
    name: "Subscribe",
    description: "When someone subscribes to the streamer.",
    manualMetadata: { ...sampleUser, [MetaKey.subscribeMonths]: 1 },
    activityFeed: {
      icon: "fad fa-star",
      getMessage: (d) => `${who(d)} subscribed (month ${text(d, MetaKey.subscribeMonths, "1")})`,
    },
  },
  {
    id: EventId.superFan,
    name: "Super Fan",
    description: "When someone becomes a Super Fan of the streamer.",
    manualMetadata: sampleUser,
    activityFeed: { icon: "fad fa-crown", getMessage: (d) => `${who(d)} became a Super Fan` },
  },
  {
    id: EventId.emote,
    name: "Emote",
    description: "When someone sends a sticker / subscriber emote on its own in chat.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.emoteId]: "7000000000000000000",
      [MetaKey.emoteImageUrl]: "",
    },
    activityFeed: { icon: "fad fa-smile", getMessage: (d) => `${who(d)} sent an emote` },
  },
  {
    id: EventId.question,
    name: "Question",
    description: "When someone asks a question with TikTok's Q&A feature.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.message]: "What game is this?",
      [MetaKey.messageHtml]: "What game is this?",
      [MetaKey.questionId]: "7000000000000000000",
    },
    activityFeed: {
      icon: "fad fa-question-circle",
      getMessage: (d) => `${who(d)} asked: ${text(d, MetaKey.message)}`,
    },
  },
  {
    id: EventId.pollStart,
    name: "Poll Started",
    description: "When a poll starts in the stream.",
    manualMetadata: {
      ...samplePoll,
      [MetaKey.pollOptions]: "Yes: 0, No: 0",
      [MetaKey.pollTotalVotes]: 0,
      [MetaKey.pollWinner]: "",
    },
    activityFeed: {
      icon: "fad fa-poll",
      getMessage: (d) => `Poll started: ${text(d, MetaKey.pollTitle, "untitled")}`,
    },
  },
  {
    id: EventId.pollUpdate,
    name: "Poll Votes Update",
    description: "When the votes of a running poll change.",
    manualMetadata: samplePoll,
    activityFeed: {
      icon: "fad fa-poll",
      getMessage: (d) => `Poll: ${text(d, MetaKey.pollOptions)}`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.pollEnd,
    name: "Poll Ended",
    description: "When a poll ends. $tiktokPollWinner holds the option(s) with the most votes.",
    manualMetadata: samplePoll,
    activityFeed: {
      icon: "fad fa-poll-h",
      getMessage: (d) =>
        `Poll ended: ${text(d, MetaKey.pollTitle, "untitled")}, winner: ${text(d, MetaKey.pollWinner, "none")}`,
    },
  },
  {
    id: EventId.messagePinned,
    name: "Message Pinned",
    description: "When the streamer or a moderator pins a message.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.message]: "Hello from TikTok!",
      [MetaKey.messageHtml]: "Hello from TikTok!",
      [MetaKey.messageId]: "7000000000000000000",
    },
    activityFeed: {
      icon: "fad fa-thumbtack",
      getMessage: (d) => `Pinned message by ${who(d)}: ${text(d, MetaKey.message)}`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.messageDeleted,
    name: "Chat Message Deleted",
    description:
      "When a moderator deletes a chat message (or all messages of a viewer). Only fires for messages received in this session, up to the last 500.",
    manualMetadata: {
      ...sampleUser,
      [MetaKey.message]: "Hello from TikTok!",
      [MetaKey.messageHtml]: "Hello from TikTok!",
      [MetaKey.messageId]: "7000000000000000000",
    },
    activityFeed: {
      icon: "fad fa-trash",
      getMessage: (d) => `Message of ${who(d)} deleted: ${text(d, MetaKey.message)}`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.battleStart,
    name: "Battle Started",
    description: "When a LIVE battle (match) with other streamers starts.",
    manualMetadata: { ...sampleBattle, [MetaKey.battleScore]: 0, [MetaKey.battleOpponentScore]: 0 },
    activityFeed: {
      icon: "fad fa-swords",
      getMessage: (d) =>
        `Battle started against ${text(d, MetaKey.battleOpponents, "another streamer")}`,
    },
  },
  {
    id: EventId.battleUpdate,
    name: "Battle Score Update",
    description: "When the score of a running battle changes.",
    manualMetadata: sampleBattle,
    activityFeed: {
      icon: "fad fa-swords",
      getMessage: (d) =>
        `Battle score ${text(d, MetaKey.battleScore, "0")} : ${text(d, MetaKey.battleOpponentScore, "0")}`,
      excludeFromChatFeed: true,
    },
  },
  {
    id: EventId.battleEnd,
    name: "Battle Ended",
    description:
      'When a battle ends. $tiktokBattleResult is "win", "lose" or "draw" from the streamer\'s point of view.',
    manualMetadata: { ...sampleBattle, [MetaKey.battleResult]: "win" },
    activityFeed: {
      icon: "fad fa-flag-checkered",
      getMessage: (d) =>
        `Battle against ${text(d, MetaKey.battleOpponents, "another streamer")} ended: ${text(d, MetaKey.battleResult, "unknown")} (${text(d, MetaKey.battleScore, "0")} : ${text(d, MetaKey.battleOpponentScore, "0")})`,
    },
  },
  {
    id: EventId.goalUpdate,
    name: "Goal Update",
    description: "When the progress of the stream's LIVE goal changes.",
    manualMetadata: {
      [MetaKey.goalDescription]: "Road to 1000 roses",
      [MetaKey.goalProgress]: 250,
      [MetaKey.goalTarget]: 1000,
      [MetaKey.goalCompleted]: false,
      [MetaKey.goalContributor]: "example_viewer",
    },
    activityFeed: {
      icon: "fad fa-bullseye-arrow",
      getMessage: (d) =>
        `Goal ${text(d, MetaKey.goalDescription)}: ${text(d, MetaKey.goalProgress, "0")} / ${text(d, MetaKey.goalTarget, "0")}`,
      excludeFromChatFeed: true,
    },
  },
];

export const tiktokEventSource: EventSource = {
  id: EVENT_SOURCE_ID,
  name: "TikTok LIVE",
  description: "Chat and events from a TikTok LIVE stream.",
  events,
};
