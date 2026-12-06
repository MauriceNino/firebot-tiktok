import { describe, expect, it } from "vitest";
import { MetaKey } from "../src/events/ids";
import { mapViewerDetails } from "../src/mapping/viewer";

describe("mapViewerDetails", () => {
  it("has empty defaults for a bare payload", () => {
    expect(mapViewerDetails({})).toEqual({
      [MetaKey.profilePictureUrl]: "",
      [MetaKey.roles]: "",
      [MetaKey.badges]: "",
      [MetaKey.fanClubLevel]: 0,
      [MetaKey.gifterLevel]: 0,
      [MetaKey.isBroadcaster]: false,
      [MetaKey.isModerator]: false,
      [MetaKey.isSubscriber]: false,
      [MetaKey.isFanClubMember]: false,
      [MetaKey.isFriend]: false,
      [MetaKey.isFollower]: false,
    });
  });

  it("reads roles from userIdentity", () => {
    const meta = mapViewerDetails({
      user: {},
      userIdentity: {
        isModeratorOfAnchor: true,
        isSubscriberOfAnchor: true,
        isMutualFollowingWithAnchor: true,
      },
    });
    expect(meta[MetaKey.isModerator]).toBe(true);
    expect(meta[MetaKey.isSubscriber]).toBe(true);
    expect(meta[MetaKey.isFriend]).toBe(true);
    expect(meta[MetaKey.isFollower]).toBe(true);
    expect(meta[MetaKey.isBroadcaster]).toBe(false);
    expect(meta[MetaKey.roles]).toBe("moderator, subscriber, friend, follower");
  });

  it("falls back to the user object: follow status, admin flag and badges", () => {
    const meta = mapViewerDetails({
      user: {
        followInfo: { followStatus: "1" },
        userAttr: { isAdmin: true },
        fansClub: { data: { level: 7 } },
        badgeList: [
          { sceneType: 8, privilegeLogExtra: { level: "23" } },
          { sceneType: 4 },
          { sceneType: 10, privilegeLogExtra: { level: "7" } },
        ],
      },
    });
    expect(meta[MetaKey.isFollower]).toBe(true);
    expect(meta[MetaKey.isFriend]).toBe(false);
    expect(meta[MetaKey.isModerator]).toBe(true);
    expect(meta[MetaKey.isSubscriber]).toBe(true);
    expect(meta[MetaKey.isFanClubMember]).toBe(true);
    expect(meta[MetaKey.fanClubLevel]).toBe(7);
    expect(meta[MetaKey.gifterLevel]).toBe(23);
    expect(meta[MetaKey.badges]).toBe("Level 23, Subscriber, Fan club 7");
  });

  it("picks an https profile picture, preferring the medium size", () => {
    expect(
      mapViewerDetails({
        user: {
          avatarThumb: { urlList: ["https://cdn/thumb.png"] },
          avatarMedium: { urlList: ["http://insecure/m.png", "https://cdn/medium.png"] },
        },
      })[MetaKey.profilePictureUrl],
    ).toBe("https://cdn/medium.png");
    expect(
      mapViewerDetails({ user: { avatarThumb: { urlList: ["javascript:alert(1)"] } } })[
        MetaKey.profilePictureUrl
      ],
    ).toBe("");
  });
});
