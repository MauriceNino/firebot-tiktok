export const EVENT_SOURCE_ID = "tiktok";

export const EventId = {
  chatMessage: "chat-message",
  gift: "gift",
  giftStreak: "gift-streak",
  follow: "follow",
  share: "share",
  like: "like",
  memberJoin: "member-join",
  viewerCount: "viewer-count",
  streamEnd: "stream-end",
  connected: "connected",
  disconnected: "disconnected",
} as const;

export type EventIdValue = (typeof EventId)[keyof typeof EventId];

/** Full `source:event` id as Firebot expects it in variable/filter definitions. */
export function fullEventId(id: EventIdValue): string {
  return `${EVENT_SOURCE_ID}:${id}`;
}

/** Event metadata keys. Prefixed so they never collide with Twitch metadata. */
export const MetaKey = {
  username: "tiktokUsername",
  userId: "tiktokUserId",
  displayName: "tiktokDisplayName",
  displayNameHtml: "tiktokDisplayNameHtml",
  profilePictureUrl: "tiktokProfilePictureUrl",
  roles: "tiktokRoles",
  badges: "tiktokBadges",
  isBroadcaster: "tiktokIsBroadcaster",
  isModerator: "tiktokIsModerator",
  isSubscriber: "tiktokIsSubscriber",
  isFanClubMember: "tiktokIsFanClubMember",
  isFriend: "tiktokIsFriend",
  isFollower: "tiktokIsFollower",
  fanClubLevel: "tiktokFanClubLevel",
  gifterLevel: "tiktokGifterLevel",
  message: "tiktokMessage",
  messageHtml: "tiktokMessageHtml",
  giftName: "tiktokGiftName",
  giftId: "tiktokGiftId",
  giftImageUrl: "tiktokGiftImageUrl",
  giftCount: "tiktokGiftCount",
  diamondsPerGift: "tiktokDiamondsPerGift",
  diamonds: "tiktokDiamonds",
  likeCount: "tiktokLikeCount",
  totalLikeCount: "tiktokTotalLikeCount",
  viewerCount: "tiktokViewerCount",
  streamerUsername: "tiktokStreamerUsername",
  disconnectReason: "tiktokDisconnectReason",
} as const;
