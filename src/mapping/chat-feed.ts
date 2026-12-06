import { randomUUID } from "node:crypto";
import { MetaKey } from "../events/ids";
import type { EventMeta } from "./events";
import { pick } from "./fields";

export interface ChatFeedBadge {
  title: string;
  url: string;
}

/**
 * Item shape of Firebot's dashboard chat feed (`chat:new-chat-feed-item`).
 * Only the fields the dashboard needs for a plain viewer message are set.
 */
export interface ChatFeedItem {
  id: string;
  type: "message";
  data: {
    id: string;
    timestamp: number;
    timestampDisplay: string;
    username: string;
    userId: string;
    userDisplayName: string;
    profilePicUrl?: string;
    rawText: string;
    parts: Array<{ type: "text"; text: string }>;
    roles: string[];
    badges: ChatFeedBadge[];
    isBroadcaster: boolean;
    isMod: boolean;
    isSubscriber: boolean;
    whisper: boolean;
    action: boolean;
    tagged: boolean;
    isSharedChatMessage: boolean;
    /** Disables the dashboard's Twitch context menu (ban, timeout, ...), which can't act on TikTok users. */
    isExtension: boolean;
  };
}

/** Marks a message as coming from TikTok. Inline so it needs no network access. */
export const TIKTOK_BADGE: ChatFeedBadge = {
  title: "TikTok",
  url:
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 36 36">' +
        '<rect width="36" height="36" rx="8" fill="#000"/>' +
        '<path d="M20 8h3.2c.2 2.6 1.8 4.3 4.3 4.5v3.3c-1.6 0-3-.5-4.3-1.4v6.6c0 3.7-2.6 6-5.9 6-3.2 0-5.7-2.5-5.7-5.6 0-3.4 2.9-5.9 6.4-5.5v3.4c-1.6-.4-3 .6-3 2.1 0 1.2 1 2.1 2.2 2.1 1.3 0 2.2-.9 2.2-2.4V8z" fill="#fe2c55"/>' +
        '<path d="M19 7h3.2c.2 2.6 1.8 4.3 4.3 4.5v3.3c-1.6 0-3-.5-4.3-1.4v6.6c0 3.7-2.6 6-5.9 6-3.2 0-5.7-2.5-5.7-5.6 0-3.4 2.9-5.9 6.4-5.5v3.4c-1.6-.4-3 .6-3 2.1 0 1.2 1 2.1 2.2 2.1 1.3 0 2.2-.9 2.2-2.4V7z" fill="#fff"/>' +
        "</svg>",
    ),
};

const MAX_BADGES = 4;

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** Only https URLs are forwarded to the dashboard; the payload is untrusted. */
function firstHttpsUrl(image: unknown): string | undefined {
  const urls = pick(image, "urlList");
  if (!Array.isArray(urls)) {
    return undefined;
  }
  const found = urls.find((u): u is string => typeof u === "string" && u.startsWith("https://"));
  return found;
}

const BADGE_TITLES: Record<number, string> = {
  1: "Admin",
  4: "Subscriber",
  7: "New subscriber",
  8: "Level",
  10: "Fan club",
  12: "Streamer",
};

/** Image badges TikTok attached to the user (subscriber, level, fan club, ...). */
export function mapBadges(payload: unknown): ChatFeedBadge[] {
  const list = pick(payload, "user", "badgeList");
  if (!Array.isArray(list)) {
    return [];
  }
  const badges: ChatFeedBadge[] = [];
  for (const badge of list) {
    const url =
      firstHttpsUrl(pick(badge, "image", "image")) ?? firstHttpsUrl(pick(badge, "combine", "icon"));
    if (!url) {
      continue;
    }
    const scene = pick(badge, "sceneType");
    badges.push({ title: BADGE_TITLES[typeof scene === "number" ? scene : -1] ?? "Badge", url });
    if (badges.length >= MAX_BADGES) {
      break;
    }
  }
  return badges;
}

/** Builds a dashboard chat feed item from a raw chat payload and its mapped metadata. */
export function buildChatFeedItem(
  payload: unknown,
  meta: EventMeta,
  now: Date = new Date(),
): ChatFeedItem {
  const id = randomUUID();
  const username = str(meta[MetaKey.username]);
  const displayName = str(meta[MetaKey.displayName]) || username;
  const message = str(meta[MetaKey.message]);

  const isBroadcaster = pick(payload, "userIdentity", "isAnchor") === true;
  const isMod = pick(payload, "userIdentity", "isModeratorOfAnchor") === true;
  const isSubscriber = pick(payload, "userIdentity", "isSubscriberOfAnchor") === true;
  const roles = [
    ...(isBroadcaster ? ["broadcaster"] : []),
    ...(isMod ? ["mod"] : []),
    ...(isSubscriber ? ["sub"] : []),
  ];

  const profilePicUrl = firstHttpsUrl(pick(payload, "user", "avatarThumb"));

  return {
    id,
    type: "message",
    data: {
      id,
      timestamp: now.getTime(),
      timestampDisplay: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      username: username || displayName,
      userId: str(meta[MetaKey.userId]),
      userDisplayName: displayName,
      ...(profilePicUrl ? { profilePicUrl } : {}),
      rawText: message,
      parts: [{ type: "text", text: message }],
      roles,
      badges: [TIKTOK_BADGE, ...mapBadges(payload)],
      isBroadcaster,
      isMod,
      isSubscriber,
      whisper: false,
      action: false,
      tagged: false,
      isSharedChatMessage: false,
      isExtension: true,
    },
  };
}
