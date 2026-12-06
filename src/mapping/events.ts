import { EventId, type EventIdValue, MetaKey } from "../events/ids";
import { asCount, asId, asString, firstHttpsUrl, pick } from "./fields";
import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, escapeHtml, sanitizeText } from "./text";
import { ViewerRole, mapViewerDetails } from "./viewer";

export type EventMeta = Record<string, string | number | boolean>;

export interface MappedEvent {
  eventId: EventIdValue;
  meta: EventMeta;
}

/** A gift update as it arrives from the wire, normalized. */
export interface GiftUpdate {
  userId: string;
  giftId: string;
  groupId: string;
  giftName: string;
  /** https URL of the gift's picture, or empty. */
  giftImageUrl: string;
  diamondsPerGift: number;
  /** Cumulative repeat count of the streak at this update (>= 1). */
  repeatCount: number;
  streakable: boolean;
  /** `true` on the final update of a streak. */
  repeatEnd: boolean;
  user: EventMeta;
}

export function mapUser(payload: unknown): EventMeta {
  const username = sanitizeText(asString(pick(payload, "user", "displayId")), MAX_NAME_LENGTH);
  const nickname = sanitizeText(asString(pick(payload, "user", "nickname")), MAX_NAME_LENGTH);
  const displayName = nickname || username;
  return {
    [MetaKey.username]: username,
    [MetaKey.userId]: asId(pick(payload, "user", "id")),
    [MetaKey.displayName]: displayName,
    [MetaKey.displayNameHtml]: escapeHtml(displayName),
    ...mapViewerDetails(payload),
  };
}

export function mapChat(payload: unknown): MappedEvent {
  const message = sanitizeText(asString(pick(payload, "content")), MAX_MESSAGE_LENGTH);
  return {
    eventId: EventId.chatMessage,
    meta: {
      ...mapUser(payload),
      [MetaKey.message]: message,
      [MetaKey.messageHtml]: escapeHtml(message),
      [MetaKey.messageId]: asId(pick(payload, "common", "msgId")),
    },
  };
}

/** Whoever just followed is a follower, whatever the (possibly stale) payload says. */
export function mapFollow(payload: unknown): MappedEvent {
  const meta = mapUser(payload);
  if (meta[MetaKey.isFollower] !== true) {
    meta[MetaKey.isFollower] = true;
    const roles = String(meta[MetaKey.roles]);
    meta[MetaKey.roles] = roles ? `${roles}, ${ViewerRole.follower}` : ViewerRole.follower;
  }
  return { eventId: EventId.follow, meta };
}

export function mapShare(payload: unknown): MappedEvent {
  return { eventId: EventId.share, meta: mapUser(payload) };
}

export function mapMemberJoin(payload: unknown): MappedEvent {
  return { eventId: EventId.memberJoin, meta: mapUser(payload) };
}

export function mapLike(payload: unknown): MappedEvent {
  return {
    eventId: EventId.like,
    meta: {
      ...mapUser(payload),
      [MetaKey.likeCount]: asCount(pick(payload, "count")),
      [MetaKey.totalLikeCount]: asCount(pick(payload, "total")),
    },
  };
}

/** `roomUser` carries the current audience size in `total`. */
export function mapViewerCount(payload: unknown): MappedEvent {
  return {
    eventId: EventId.viewerCount,
    meta: { [MetaKey.viewerCount]: asCount(pick(payload, "total")) },
  };
}

export function mapStreamEnd(streamerUsername: string): MappedEvent {
  return {
    eventId: EventId.streamEnd,
    meta: { [MetaKey.streamerUsername]: streamerUsername },
  };
}

export function mapConnected(streamerUsername: string): MappedEvent {
  return {
    eventId: EventId.connected,
    meta: { [MetaKey.streamerUsername]: streamerUsername },
  };
}

export function mapDisconnected(streamerUsername: string, reason: string): MappedEvent {
  return {
    eventId: EventId.disconnected,
    meta: {
      [MetaKey.streamerUsername]: streamerUsername,
      [MetaKey.disconnectReason]: sanitizeText(reason, MAX_NAME_LENGTH),
    },
  };
}

/**
 * Normalizes a gift payload. A missing `gift` object (the protocol sometimes
 * omits it) degrades to an unnamed, non-streakable, zero-diamond gift instead
 * of dropping the event.
 */
export function parseGiftUpdate(payload: unknown): GiftUpdate {
  const giftId = asId(pick(payload, "giftId")) || asId(pick(payload, "gift", "id"));
  const rawName = asString(pick(payload, "gift", "name"));
  const hasGift = typeof pick(payload, "gift") === "object" && pick(payload, "gift") !== null;
  return {
    userId: asId(pick(payload, "user", "id")),
    giftId,
    groupId: asId(pick(payload, "groupId")),
    giftName: sanitizeText(rawName, MAX_NAME_LENGTH) || (giftId ? `Gift #${giftId}` : "Gift"),
    giftImageUrl:
      firstHttpsUrl(pick(payload, "gift", "image")) ??
      firstHttpsUrl(pick(payload, "gift", "icon")) ??
      "",
    diamondsPerGift: asCount(pick(payload, "gift", "diamondCount")),
    repeatCount: Math.max(1, asCount(pick(payload, "repeatCount"))),
    streakable: hasGift && pick(payload, "gift", "type") === 1,
    repeatEnd: pick(payload, "repeatEnd") === 1,
    user: mapUser(payload),
  };
}

/**
 * Maps a gift to a Firebot event: the final `gift`, or a `gift-streak` progress
 * update. Both carry the same metadata; only the count differs in meaning.
 */
export function mapGift(
  update: GiftUpdate,
  count: number,
  eventId: typeof EventId.gift | typeof EventId.giftStreak = EventId.gift,
): MappedEvent {
  return {
    eventId,
    meta: {
      ...update.user,
      [MetaKey.giftName]: update.giftName,
      [MetaKey.giftId]: update.giftId,
      [MetaKey.giftImageUrl]: update.giftImageUrl,
      [MetaKey.giftCount]: count,
      [MetaKey.diamondsPerGift]: update.diamondsPerGift,
      [MetaKey.diamonds]: update.diamondsPerGift * count,
    },
  };
}
