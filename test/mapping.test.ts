import { describe, expect, it } from "vitest";
import { EventId, MetaKey } from "../src/events/ids";
import {
  mapChat,
  mapDisconnected,
  mapFollow,
  mapGift,
  mapLike,
  mapMemberJoin,
  mapShare,
  mapViewerCount,
  parseGiftUpdate,
} from "../src/mapping/events";
import { mapViewerDetails } from "../src/mapping/viewer";
import { payloads } from "./helpers";

/** What `mapViewerDetails` yields when the payload carries no role data. */
const noDetails = mapViewerDetails({});

describe("chat mapping", () => {
  it("maps the modern payload shape", () => {
    expect(mapChat(payloads.chat("hello"))).toEqual({
      eventId: EventId.chatMessage,
      meta: {
        [MetaKey.username]: "viewer_one",
        [MetaKey.userId]: "7000000000000000001",
        [MetaKey.displayName]: "Viewer One",
        [MetaKey.displayNameHtml]: "Viewer One",
        ...noDetails,
        [MetaKey.message]: "hello",
        [MetaKey.messageHtml]: "hello",
        [MetaKey.messageId]: "",
      },
    });
  });

  it("does not throw when nested messages are absent", () => {
    const { meta } = mapChat({});
    expect(meta).toEqual({
      [MetaKey.username]: "",
      [MetaKey.userId]: "",
      [MetaKey.displayName]: "",
      [MetaKey.displayNameHtml]: "",
      ...noDetails,
      [MetaKey.message]: "",
      [MetaKey.messageHtml]: "",
      [MetaKey.messageId]: "",
    });
  });

  it("keeps 64-bit ids as exact strings, from string or bigint", () => {
    expect(mapChat({ user: { id: "9223372036854775807" } }).meta[MetaKey.userId]).toBe(
      "9223372036854775807",
    );
    expect(mapChat({ user: { id: 9223372036854775807n } }).meta[MetaKey.userId]).toBe(
      "9223372036854775807",
    );
  });

  it("falls back to the username when there is no nickname", () => {
    expect(mapChat({ user: { displayId: "only_id" } }).meta[MetaKey.displayName]).toBe("only_id");
  });

  it("sanitizes viewer-supplied text and caps the length", () => {
    const { meta } = mapChat({ content: `hi\n${"x".repeat(1000)}`, user: { nickname: "a‮b" } });
    expect(String(meta[MetaKey.message])).not.toContain("\n");
    expect(Array.from(String(meta[MetaKey.message])).length).toBeLessThanOrEqual(500);
    expect(meta[MetaKey.displayName]).toBe("a b");
  });

  it("provides HTML-escaped variants while the plain variables stay plain", () => {
    const { meta } = mapChat({
      content: `<img src=x onerror="alert(1)"> & more`,
      user: { id: "1", displayId: "u", nickname: "<b>Bob</b>" },
    });
    expect(meta[MetaKey.message]).toBe(`<img src=x onerror="alert(1)"> & more`);
    expect(meta[MetaKey.messageHtml]).toBe(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; more",
    );
    expect(meta[MetaKey.displayName]).toBe("<b>Bob</b>");
    expect(meta[MetaKey.displayNameHtml]).toBe("&lt;b&gt;Bob&lt;/b&gt;");
  });

  it("ignores wrongly typed fields instead of throwing", () => {
    const { meta } = mapChat({ content: 42, user: { id: {}, displayId: [] } });
    expect(meta[MetaKey.message]).toBe("");
    expect(meta[MetaKey.userId]).toBe("");
  });
});

describe("other event mapping", () => {
  it("maps follow, share and member join to user metadata only", () => {
    for (const [mapper, id] of [
      [mapShare, EventId.share],
      [mapMemberJoin, EventId.memberJoin],
    ] as const) {
      const event = mapper({ user: { id: "1", displayId: "u", nickname: "U" } });
      expect(event.eventId).toBe(id);
      expect(event.meta).toEqual({
        [MetaKey.username]: "u",
        [MetaKey.userId]: "1",
        [MetaKey.displayName]: "U",
        [MetaKey.displayNameHtml]: "U",
        ...noDetails,
      });
    }
  });

  it("marks whoever follows as a follower", () => {
    const { eventId, meta } = mapFollow({ user: { id: "1", displayId: "u" } });
    expect(eventId).toBe(EventId.follow);
    expect(meta[MetaKey.isFollower]).toBe(true);
    expect(meta[MetaKey.roles]).toBe("follower");
  });

  it("maps likes with per-update and total counts (string totals)", () => {
    const { meta } = mapLike({ user: { id: "1" }, count: 3, total: "1234" });
    expect(meta[MetaKey.likeCount]).toBe(3);
    expect(meta[MetaKey.totalLikeCount]).toBe(1234);
  });

  it("maps the current viewer count from roomUser.total", () => {
    expect(mapViewerCount({ total: 42, totalUser: "9999" }).meta).toEqual({
      [MetaKey.viewerCount]: 42,
    });
    expect(mapViewerCount({}).meta[MetaKey.viewerCount]).toBe(0);
  });

  it("maps a disconnect reason", () => {
    expect(mapDisconnected("someone", "code 1006: gone").meta[MetaKey.disconnectReason]).toBe(
      "code 1006: gone",
    );
  });
});

describe("gift parsing", () => {
  it("reads streakable gifts (type 1) and repeatEnd === 1", () => {
    const update = parseGiftUpdate(payloads.gift({ repeatCount: 7, repeatEnd: 1 }));
    expect(update).toMatchObject({
      giftId: "5655",
      giftName: "Rose",
      diamondsPerGift: 1,
      repeatCount: 7,
      streakable: true,
      repeatEnd: true,
    });
  });

  it("reads an https gift picture and the gift id into the event", () => {
    const update = parseGiftUpdate(
      payloads.gift({
        gift: {
          name: "Rose",
          diamondCount: 1,
          type: 1,
          image: { urlList: ["http://insecure/rose.png", "https://cdn/rose.png"] },
        },
      }),
    );
    expect(update.giftImageUrl).toBe("https://cdn/rose.png");
    const { meta } = mapGift(update, 2);
    expect(meta[MetaKey.giftImageUrl]).toBe("https://cdn/rose.png");
    expect(meta[MetaKey.giftId]).toBe("5655");
    expect(parseGiftUpdate(payloads.gift()).giftImageUrl).toBe("");
  });

  it("treats other gift types as non-streakable", () => {
    const update = parseGiftUpdate(
      payloads.gift({ gift: { name: "Galaxy", diamondCount: 1000, type: 2 } }),
    );
    expect(update.streakable).toBe(false);
    expect(update.diamondsPerGift).toBe(1000);
  });

  it("degrades gracefully when the gift object is missing", () => {
    const update = parseGiftUpdate({ giftId: "42", user: { id: "1" }, repeatCount: 0 });
    expect(update.giftName).toBe("Gift #42");
    expect(update.diamondsPerGift).toBe(0);
    expect(update.streakable).toBe(false);
    expect(update.repeatCount).toBe(1);
  });
});
