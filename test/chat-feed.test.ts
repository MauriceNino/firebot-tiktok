import { describe, expect, it } from "vitest";
import { TIKTOK_BADGE, buildChatFeedItem } from "../src/mapping/chat-feed";
import { mapChat } from "../src/mapping/events";

const payload = {
  user: {
    id: "1",
    displayId: "viewer",
    nickname: "Viewer",
    avatarThumb: { urlList: ["http://insecure/a.png", "https://cdn/a.png"] },
    badgeList: [
      { sceneType: 4, image: { image: { urlList: ["https://cdn/sub.png"] } } },
      { sceneType: 1, image: { image: { urlList: ["javascript:alert(1)"] } } },
      { sceneType: 8, combine: { icon: { urlList: ["https://cdn/level.png"] } } },
    ],
  },
  content: "hi",
  userIdentity: { isModeratorOfAnchor: true, isSubscriberOfAnchor: true, isAnchor: false },
};

describe("buildChatFeedItem", () => {
  it("maps avatar, roles and badges, and marks the message as TikTok", () => {
    const { data } = buildChatFeedItem(payload, mapChat(payload).meta);
    expect(data.profilePicUrl).toBe("https://cdn/a.png");
    expect(data.roles).toEqual(["mod", "sub"]);
    expect(data.isMod).toBe(true);
    expect(data.badges).toEqual([
      TIKTOK_BADGE,
      { title: "Subscriber", url: "https://cdn/sub.png" },
      { title: "Level", url: "https://cdn/level.png" },
    ]);
    expect(data.rawText).toBe("hi");
  });

  it("disables the dashboard's Twitch context menu", () => {
    const { data } = buildChatFeedItem(payload, mapChat(payload).meta);
    expect(data.isExtension).toBe(true);
  });

  it("copes with a bare payload", () => {
    const { data } = buildChatFeedItem({}, mapChat({}).meta);
    expect(data.profilePicUrl).toBeUndefined();
    expect(data.roles).toEqual([]);
    expect(data.badges).toEqual([TIKTOK_BADGE]);
  });
});
