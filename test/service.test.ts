import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventId, MetaKey } from "../src/events/ids";
import { TikTokService, normalizeUsername } from "../src/service";
import { FakeConnection, createLogger, defaultUser, payloads } from "./helpers";

function setup() {
  const connections: FakeConnection[] = [];
  const trigger = vi.fn<(s: string, e: string, m: Record<string, unknown>) => Promise<void>>(() =>
    Promise.resolve(),
  );
  const service = new TikTokService({
    factory: () => {
      const c = new FakeConnection();
      connections.push(c);
      return c;
    },
    logger: createLogger(),
    trigger,
    random: () => 0,
  });
  const events = () => trigger.mock.calls.map(([, id, meta]) => ({ id, meta }));
  return { service, connections, trigger, events };
}

/** Applies the settings, then connects like Firebot's connection toggle does. */
async function start(service: TikTokService) {
  await service.configure(settings);
  await service.connect();
}

const flush = () => vi.advanceTimersByTimeAsync(0);
const settings = { username: "streamer", apiKey: "" };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("normalizeUsername", () => {
  it.each([
    ["streamer", "streamer"],
    ["@streamer", "streamer"],
    ["  @streamer  ", "streamer"],
    ["https://www.tiktok.com/@streamer/live", "streamer"],
    ["", ""],
  ])("%j -> %j", (input, expected) => {
    expect(normalizeUsername(input)).toBe(expected);
  });
});

describe("TikTokService", () => {
  it("connects when asked and emits `connected`", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    expect(connections).toHaveLength(1);
    expect(events()).toEqual([
      { id: EventId.connected, meta: { [MetaKey.streamerUsername]: "streamer" } },
    ]);
  });

  it("does not connect on configure alone, only when asked", async () => {
    const { service, connections } = setup();
    await service.configure(settings);
    await flush();
    expect(connections).toHaveLength(0);

    await service.connect();
    await flush();
    expect(connections).toHaveLength(1);
  });

  it("restarts a running connection when settings change, but not an idle one", async () => {
    const { service, connections } = setup();
    await start(service);
    await flush();
    await service.configure({ ...settings, username: "someone_else" });
    await flush();
    expect(connections).toHaveLength(2);

    await service.disconnect();
    await service.configure(settings);
    await flush();
    expect(connections).toHaveLength(2);
  });

  it("reports connection changes and disconnects on request", async () => {
    const changes: boolean[] = [];
    const service = new TikTokService({
      factory: () => new FakeConnection(),
      logger: createLogger(),
      trigger: () => Promise.resolve(),
      onConnectionChange: (c) => changes.push(c),
    });
    await start(service);
    await flush();
    await service.disconnect();

    expect(changes).toEqual([false, true, false]);
    expect(service.state).toBe("idle");
  });

  it("notifies the user about fatal errors", async () => {
    const notify = vi.fn<(n: unknown) => void>();
    const service = new TikTokService({
      factory: () => {
        const c = new FakeConnection();
        c.connectError = new Error("user not found");
        return c;
      },
      logger: createLogger(),
      trigger: () => Promise.resolve(),
      isFatalError: () => true,
      notify,
    });
    await start(service);
    await flush();

    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "alert",
        message: expect.stringContaining("user not found"),
      }),
    );
  });

  it("does nothing without a username", async () => {
    const { service, connections } = setup();
    await service.configure({ ...settings, username: "  " });
    await flush();
    expect(connections).toHaveLength(0);
  });

  it("turns a chat payload into a Firebot event", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    connections[0]?.emit("chat", payloads.chat("hi there"));
    const chat = events().find((e) => e.id === EventId.chatMessage);
    expect(chat?.meta).toMatchObject({
      [MetaKey.message]: "hi there",
      [MetaKey.username]: "viewer_one",
    });
  });

  it("fires one gift event per streak, at its end", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    connections[0]?.emit("gift", payloads.gift({ repeatCount: 1 }));
    connections[0]?.emit("gift", payloads.gift({ repeatCount: 3 }));
    expect(events().filter((e) => e.id === EventId.gift)).toHaveLength(0);
    connections[0]?.emit("gift", payloads.gift({ repeatCount: 3, repeatEnd: 1 }));

    const gifts = events().filter((e) => e.id === EventId.gift);
    expect(gifts).toHaveLength(1);
    expect(gifts[0]?.meta[MetaKey.giftCount]).toBe(3);
  });

  it("flushes open gift streaks when the stream ends, then emits stream-end", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    connections[0]?.emit("gift", payloads.gift({ repeatCount: 2 }));
    connections[0]?.emit("streamEnd", { action: 3 });

    expect(
      events()
        .map((e) => e.id)
        .slice(-2),
    ).toEqual([EventId.gift, EventId.streamEnd]);
  });

  it("emits `disconnected` and flushes streaks when the connection drops", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    connections[0]?.emit("gift", payloads.gift({ repeatCount: 2 }));
    connections[0]?.emit("disconnected", { code: 1006, reason: "lost" });

    expect(
      events()
        .map((e) => e.id)
        .slice(-2),
    ).toEqual([EventId.gift, EventId.disconnected]);
  });

  it("only emits viewer-count when the number changes", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();

    for (const total of [10, 10, 12, 12, 10]) {
      connections[0]?.emit("roomUser", { total });
    }
    const counts = events()
      .filter((e) => e.id === EventId.viewerCount)
      .map((e) => e.meta[MetaKey.viewerCount]);
    expect(counts).toEqual([10, 12, 10]);
  });

  it("survives a malformed payload without throwing", async () => {
    const { service, connections } = setup();
    await start(service);
    await flush();
    expect(() => {
      connections[0]?.emit("chat", null);
      connections[0]?.emit("gift", "garbage");
      connections[0]?.emit("like", 42);
    }).not.toThrow();
  });

  it("keeps working when triggering an event rejects", async () => {
    const { service, connections, trigger } = setup();
    trigger.mockRejectedValueOnce(new Error("firebot says no"));
    await start(service);
    await flush();
    expect(() => connections[0]?.emit("chat", payloads.chat("hi"))).not.toThrow();
    await flush();
  });

  it("reconfiguring replaces the connection; dispose leaves nothing running", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();
    await service.configure({ ...settings, username: "someone_else" });
    await flush();
    expect(connections).toHaveLength(2);
    expect(connections[0]?.listenerCount("chat")).toBe(0);

    const before = events().length;
    connections[0]?.emit("chat", payloads.chat("stale"));
    expect(events()).toHaveLength(before);

    connections[1]?.emit("gift", payloads.gift({ repeatCount: 2 }));
    await service.dispose();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(events().filter((e) => e.id === EventId.gift)).toHaveLength(0);
  });

  it("reports the toggle as ready when TikTok can't tell whether an offline channel is live", async () => {
    const changes: boolean[] = [];
    const notify = vi.fn<(n: { title: string }) => void>();
    const service = new TikTokService({
      factory: () => {
        const c = new FakeConnection();
        c.liveError = new Error("Failed to retrieve live status from all sources.");
        return c;
      },
      logger: createLogger(),
      trigger: () => Promise.resolve(),
      onConnectionChange: (c) => changes.push(c),
      notify,
    });
    await start(service);
    await flush();
    await vi.advanceTimersByTimeAsync(5 * 60_000);

    expect(service.state).toBe("waiting-for-live");
    expect(changes.at(-1)).toBe(true);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0].title).toContain("waiting for stream");
    await service.dispose();
  });

  it("does not report a subscription announcement as a viewer joining", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();
    connections[0]?.emit("member", { user: defaultUser, action: 3 });
    connections[0]?.emit("member", { user: defaultUser, action: 1 });
    connections[0]?.emit("subNotify", { user: defaultUser, messageType: 0, subMonth: "1" });
    await flush();
    expect(events().map((e) => e.id)).toEqual([
      EventId.connected,
      EventId.memberJoin,
      EventId.subscribe,
    ]);
  });

  it("reports a deleted chat message with its author and text", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();
    connections[0]?.emit("chat", { ...payloads.chat("oops"), common: { msgId: "m1" } });
    connections[0]?.emit("imDelete", { deleteMsgIds: ["m1"], deleteUserIds: [] });
    await flush();
    const deleted = events().find((e) => e.id === EventId.messageDeleted);
    expect(deleted?.meta[MetaKey.message]).toBe("oops");
    expect(deleted?.meta[MetaKey.username]).toBe("viewer_one");
  });

  it("wires battles, polls, emotes, questions, pins, goals and super fans", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();
    const c = connections[0];
    c?.emit("linkMicBattle", { battleId: "b1", action: 4 });
    c?.emit("pollMessage", { pollId: "p", startContent: { title: "Q", optionList: [] } });
    c?.emit("emote", { user: defaultUser, emoteList: [] });
    c?.emit("questionNew", { data: { content: "?", user: defaultUser } });
    c?.emit("roomPin", { action: 1, chatMessage: { content: "x", user: defaultUser } });
    c?.emit("goalUpdate", { goal: { description: "g" } });
    c?.emit("superFanJoin", { user: defaultUser });
    await flush();
    expect(events().map((e) => e.id)).toEqual([
      EventId.connected,
      EventId.battleStart,
      EventId.pollStart,
      EventId.emote,
      EventId.question,
      EventId.messagePinned,
      EventId.goalUpdate,
      EventId.superFan,
    ]);
  });

  it("does not trigger turned-off events", async () => {
    const { service, connections, events } = setup();
    await service.configure({ ...settings, disabledEvents: [EventId.like] });
    await service.connect();
    await flush();
    connections[0]?.emit("like", { user: defaultUser, count: 4, total: "4" });
    connections[0]?.emit("follow", { user: defaultUser });
    await flush();
    expect(events().map((e) => e.id)).toEqual([EventId.connected, EventId.follow]);
  });

  it("applies event options without reconnecting", async () => {
    const { service, connections, events } = setup();
    await start(service);
    await flush();
    await service.configure({ ...settings, disabledEvents: [EventId.follow] });
    await flush();
    expect(connections).toHaveLength(1);
    expect(service.state).toBe("connected");
    connections[0]?.emit("follow", { user: defaultUser });
    await flush();
    expect(events().map((e) => e.id)).toEqual([EventId.connected]);
  });

  it("uses the configured gift streak timeout", async () => {
    const { service, connections, events } = setup();
    await service.configure({ ...settings, giftStreakTimeoutMs: 3_000 });
    await service.connect();
    await flush();
    connections[0]?.emit("gift", payloads.gift({ repeatCount: 2 }));
    await vi.advanceTimersByTimeAsync(2_900);
    expect(events().filter((e) => e.id === EventId.gift)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(200);
    const gifts = events().filter((e) => e.id === EventId.gift);
    expect(gifts).toHaveLength(1);
    expect(gifts[0]?.meta[MetaKey.giftCount]).toBe(2);
  });
});
