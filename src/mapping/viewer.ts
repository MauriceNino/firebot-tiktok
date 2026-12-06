import { MetaKey } from "../events/ids";
import { asCount, firstHttpsUrl, pick } from "./fields";

/**
 * Roles a viewer can have in the stream they are watching. The ids double as
 * the values of the `tiktokRoles` text and the role filter's presets.
 */
export const ViewerRole = {
  broadcaster: "broadcaster",
  moderator: "moderator",
  subscriber: "subscriber",
  fanClubMember: "fan club member",
  friend: "friend",
  follower: "follower",
} as const;

export type ViewerRoleValue = (typeof ViewerRole)[keyof typeof ViewerRole];

/** All roles, in the order they are listed in `tiktokRoles`. */
export const VIEWER_ROLES: readonly ViewerRoleValue[] = Object.values(ViewerRole);

/** Meta key holding the boolean for each role. */
export const ROLE_META_KEYS: Record<ViewerRoleValue, string> = {
  [ViewerRole.broadcaster]: MetaKey.isBroadcaster,
  [ViewerRole.moderator]: MetaKey.isModerator,
  [ViewerRole.subscriber]: MetaKey.isSubscriber,
  [ViewerRole.fanClubMember]: MetaKey.isFanClubMember,
  [ViewerRole.friend]: MetaKey.isFriend,
  [ViewerRole.follower]: MetaKey.isFollower,
};

/** `BadgeSceneType` values of the TikTok protocol. */
const BadgeScene = {
  admin: 1,
  subscriber: 4,
  newSubscriber: 7,
  userGrade: 8,
  fans: 10,
  anchor: 12,
} as const;

interface BadgeInfo {
  scene: number;
  level: number;
}

function readBadges(payload: unknown): BadgeInfo[] {
  const list = pick(payload, "user", "badgeList");
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((badge: unknown) => {
    const scene = pick(badge, "sceneType");
    return {
      scene: typeof scene === "number" ? scene : -1,
      level: asCount(pick(badge, "privilegeLogExtra", "level")),
    };
  });
}

/** Human-readable badge names, e.g. `Moderator, Level 12, Fan club 5`. */
function badgeNames(badges: BadgeInfo[]): string {
  const names = badges.flatMap((b): string[] => {
    switch (b.scene) {
      case BadgeScene.admin:
        return ["Moderator"];
      case BadgeScene.subscriber:
        return ["Subscriber"];
      case BadgeScene.newSubscriber:
        return ["New subscriber"];
      case BadgeScene.userGrade:
        return [b.level > 0 ? `Level ${b.level}` : "Level"];
      case BadgeScene.fans:
        return [b.level > 0 ? `Fan club ${b.level}` : "Fan club"];
      case BadgeScene.anchor:
        return ["Streamer"];
      default:
        return [];
    }
  });
  return [...new Set(names)].join(", ");
}

const identity = (payload: unknown, key: string) => pick(payload, "userIdentity", key) === true;

/**
 * Who the viewer is in this stream: roles, levels, badges and profile picture.
 *
 * TikTok sends the most reliable role data (`userIdentity`) only with chat,
 * gift and emote messages. For other events the roles fall back to what the
 * `user` object carries (follow status, admin flag, badges), so a `false`
 * there means "not known to be", not "known not to be".
 */
export function mapViewerDetails(payload: unknown): Record<string, string | number | boolean> {
  const badges = readBadges(payload);
  const hasBadge = (scene: number) => badges.some((b) => b.scene === scene);
  const followStatus = asCount(pick(payload, "user", "followInfo", "followStatus"));

  const fanClubLevel =
    asCount(pick(payload, "user", "fansClub", "data", "level")) ||
    (badges.find((b) => b.scene === BadgeScene.fans)?.level ?? 0) ||
    asCount(pick(payload, "user", "fansClubInfo", "fansLevel"));
  const gifterLevel =
    (badges.find((b) => b.scene === BadgeScene.userGrade)?.level ?? 0) ||
    asCount(pick(payload, "user", "payGrade", "level"));

  const flags: Record<ViewerRoleValue, boolean> = {
    [ViewerRole.broadcaster]: identity(payload, "isAnchor") || hasBadge(BadgeScene.anchor),
    [ViewerRole.moderator]:
      identity(payload, "isModeratorOfAnchor") ||
      pick(payload, "user", "userAttr", "isAdmin") === true ||
      hasBadge(BadgeScene.admin),
    [ViewerRole.subscriber]:
      identity(payload, "isSubscriberOfAnchor") ||
      hasBadge(BadgeScene.subscriber) ||
      hasBadge(BadgeScene.newSubscriber),
    [ViewerRole.fanClubMember]: fanClubLevel > 0,
    // followStatus: 0 none, 1 follows the streamer, 2 follows each other.
    [ViewerRole.friend]: identity(payload, "isMutualFollowingWithAnchor") || followStatus === 2,
    [ViewerRole.follower]:
      identity(payload, "isFollowerOfAnchor") ||
      identity(payload, "isMutualFollowingWithAnchor") ||
      followStatus === 1 ||
      followStatus === 2,
  };

  const avatar =
    firstHttpsUrl(pick(payload, "user", "avatarMedium")) ??
    firstHttpsUrl(pick(payload, "user", "avatarThumb")) ??
    firstHttpsUrl(pick(payload, "user", "avatarLarge")) ??
    "";

  const roles = VIEWER_ROLES.filter((role) => flags[role]);
  const meta: Record<string, string | number | boolean> = {
    [MetaKey.profilePictureUrl]: avatar,
    [MetaKey.roles]: roles.join(", "),
    [MetaKey.badges]: badgeNames(badges),
    [MetaKey.fanClubLevel]: fanClubLevel,
    [MetaKey.gifterLevel]: gifterLevel,
  };
  for (const role of VIEWER_ROLES) {
    meta[ROLE_META_KEYS[role]] = flags[role];
  }
  return meta;
}
