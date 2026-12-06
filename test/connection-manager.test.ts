import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConnectionManager,
  DEFAULT_STABLE_AFTER_MS,
  MAX_RETRY_AFTER_MS,
  type ConnectionHooks,
} from "../src/connection/connection-manager";
import type { ConnectionOptions } from "../src/connection/types";
import { FakeConnection, createLogger } from "./helpers";

const OPTIONS: ConnectionOptions = { username: "streamer" };

function setup(
  overrides: {
    isFatalError?: (e: unknown) => boolean;
    getRetryAfterMs?: (e: unknown) => number | undefined;
    isOfflineError?: (e: unknown) => boolean;
  } = {},
) {
  const connections: FakeConnection[] = [];
  const prepare: Array<(c: FakeConnection) => void> = [];
  const logger = createLogger();
  const hooks = {
    attach: vi.fn<ConnectionHooks["attach"]>(),
    onConnected: vi.fn<() => void>(),
    onDisconnected: vi.fn<(reason: string) => void>(),
    onStateChange: vi.fn<ConnectionHooks["onStateChange"] & object>(),
  };
  const manager = new ConnectionManager({
    factory: () => {
      const connection = new FakeConnection();
      prepare.shift()?.(connection);
      connections.push(connection);
      return connection;
    },
    logger,
    hooks,
    random: () => 0, // delay = half the ceiling: 1s, 2s, 4s, ...
    ...overrides,
  });
  return { manager, connections, prepare, logger, hooks };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("ConnectionManager: connecting", () => {
  it("registers listeners before connect(), and checks liveness first", async () => {
    const { manager, connections, hooks } = setup();
    hooks.attach.mockImplementation((c) => (c as FakeConnection).calls.push("attach"));

    await manager.start(OPTIONS);
    await flush();

    expect(connections[0]?.calls).toEqual([
      "on:connected",
      "on:disconnected",
      "on:error",
      "attach",
      "fetchIsLive",
      "connect",
    ]);
    expect(manager.state).toBe("connected");
    expect(hooks.onConnected).toHaveBeenCalledTimes(1);
  });

  it("waits for an offline streamer instead of failing, then connects", async () => {
    const { manager, connections, prepare, logger } = setup();
    prepare.push((c) => (c.live = false));

    await manager.start(OPTIONS);
    await flush();
    expect(manager.state).toBe("waiting-for-live");
    expect(connections[0]?.calls).not.toContain("connect");
    expect(logger.error).not.toHaveBeenCalled();

    // Still offline at the next check.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(manager.state).toBe("waiting-for-live");
    expect(connections[0]?.calls.filter((c) => c === "fetchIsLive")).toHaveLength(2);

    const stream = connections[0];
    if (stream) {
      stream.live = true;
    }
    await vi.advanceTimersByTimeAsync(60_000);
    expect(manager.state).toBe("connected");
    expect(connections).toHaveLength(1);
  });

  it("treats a failing live check as offline: waits instead of reconnecting", async () => {
    const { manager, connections, prepare, logger, hooks } = setup();
    prepare.push(
      (c) => (c.liveError = new Error("Failed to retrieve live status from all sources.")),
    );

    await manager.start(OPTIONS);
    await flush();
    expect(manager.state).toBe("waiting-for-live");
    expect(hooks.onStateChange).not.toHaveBeenCalledWith("reconnecting");

    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(manager.state).toBe("waiting-for-live");
    expect(connections).toHaveLength(1);
    expect(connections[0]?.calls).not.toContain("connect");
    expect(connections[0]?.calls.filter((c) => c === "fetchIsLive")).toHaveLength(4);
    // Reported once, not on every poll.
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0]?.[0]).toContain("Could not check whether @streamer is live");

    const stream = connections[0];
    if (stream) {
      stream.liveError = undefined;
    }
    await vi.advanceTimersByTimeAsync(60_000);
    expect(manager.state).toBe("connected");
  });

  it("goes back to waiting when connecting reports the streamer offline", async () => {
    const offline = new Error("The requested user isn't online :(");
    const { manager, connections, prepare } = setup({ isOfflineError: (e) => e === offline });
    prepare.push((c) => (c.connectError = offline));

    await manager.start(OPTIONS);
    await flush();
    expect(manager.state).toBe("waiting-for-live");
    expect(connections).toHaveLength(1);

    const stream = connections[0];
    if (stream) {
      stream.connectError = undefined;
    }
    await vi.advanceTimersByTimeAsync(60_000);
    expect(manager.state).toBe("connected");
  });

  it("still fails on a fatal error from the live check", async () => {
    const fatal = new Error("invalid username");
    const { manager, prepare } = setup({ isFatalError: (e) => e === fatal });
    prepare.push((c) => (c.liveError = fatal));

    await manager.start(OPTIONS);
    await flush();
    expect(manager.state).toBe("failed");
  });
});

describe("ConnectionManager: reconnecting", () => {
  it("reconnects after a disconnect, using exponential backoff", async () => {
    const { manager, connections, hooks } = setup();
    await manager.start(OPTIONS);
    await flush();

    connections[0]?.emit("disconnected", { code: 1006, reason: "lost" });
    await flush();
    expect(hooks.onDisconnected).toHaveBeenCalledWith("code 1006: lost");
    expect(manager.state).toBe("reconnecting");
    expect(connections).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(999);
    expect(connections).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(2);
    expect(manager.state).toBe("connected");
  });

  it("backs off further on repeated failures and resets after a success", async () => {
    const { manager, connections, prepare } = setup();
    const fail = (c: FakeConnection) => (c.connectError = new Error("boom"));
    prepare.push(fail, fail, fail);

    await manager.start(OPTIONS);
    await flush(); // attempt 1 fails -> retry in 1s
    expect(connections).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1_000); // attempt 2 fails -> retry in 2s
    expect(connections).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(connections).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1); // attempt 3 fails -> retry in 4s
    expect(connections).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(connections).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1); // attempt 4 succeeds
    expect(connections).toHaveLength(4);
    expect(manager.state).toBe("connected");

    // The counter resets once the connection has stayed up long enough.
    await vi.advanceTimersByTimeAsync(DEFAULT_STABLE_AFTER_MS);
    connections[3]?.emit("disconnected", { code: 1000 });
    await flush();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(connections).toHaveLength(5);
  });

  it("keeps backing off when the connection drops right after connecting (flapping)", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();

    // Up for far less than the stability window, then dropped, three times.
    connections[0]?.emit("disconnected", { code: 1006 });
    await flush();
    await vi.advanceTimersByTimeAsync(1_000); // retry 1 after 1s
    expect(connections).toHaveLength(2);

    connections[1]?.emit("disconnected", { code: 1006 });
    await flush();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(connections).toHaveLength(2); // second wait is 2s, not back at 1s
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(3);

    connections[2]?.emit("disconnected", { code: 1006 });
    await flush();
    await vi.advanceTimersByTimeAsync(3_999);
    expect(connections).toHaveLength(3); // third wait is 4s
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(4);
  });

  it("does not reset the backoff if the connection drops just before it counts as stable", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();
    await vi.advanceTimersByTimeAsync(DEFAULT_STABLE_AFTER_MS - 1);
    connections[0]?.emit("disconnected", { code: 1006 });
    await flush();
    expect(vi.getTimerCount()).toBe(1); // only the retry timer: the stability timer is gone
    await vi.advanceTimersByTimeAsync(1_000);
    expect(connections).toHaveLength(2);
    connections[1]?.emit("disconnected", { code: 1006 });
    await flush();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(connections).toHaveLength(2);
  });

  it("waits at least as long as the server asked after a rate limit", async () => {
    const { manager, connections, prepare, logger } = setup({
      getRetryAfterMs: (e) => (e instanceof Error && e.message === "limited" ? 30_000 : undefined),
    });
    prepare.push((c) => (c.connectError = new Error("limited")));

    await manager.start(OPTIONS);
    await flush();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(connections).toHaveLength(1); // our own backoff would have retried after 1s
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(2);
    expect(logger.info.mock.calls.map((c) => c[0]).join("\n")).toContain(
      "as requested by the server",
    );
  });

  it("uses its own backoff when that is longer than the server's hint", async () => {
    const { manager, connections, prepare } = setup({ getRetryAfterMs: () => 500 });
    prepare.push((c) => (c.connectError = new Error("limited")));
    await manager.start(OPTIONS);
    await flush();
    await vi.advanceTimersByTimeAsync(999);
    expect(connections).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(2);
  });

  it("caps an absurd server-requested wait", async () => {
    const { manager, connections, prepare } = setup({ getRetryAfterMs: () => 24 * 3_600_000 });
    prepare.push((c) => (c.connectError = new Error("limited")));
    await manager.start(OPTIONS);
    await flush();
    await vi.advanceTimersByTimeAsync(MAX_RETRY_AFTER_MS - 1);
    expect(connections).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(connections).toHaveLength(2);
  });

  it("caps the delay", async () => {
    const connections: FakeConnection[] = [];
    const manager = new ConnectionManager({
      factory: () => {
        const c = new FakeConnection();
        c.connectError = new Error("down");
        connections.push(c);
        return c;
      },
      logger: createLogger(),
      hooks: { attach: vi.fn<() => void>() },
      random: () => 0.999999,
      backoff: { baseMs: 1_000, maxMs: 5_000, factor: 2 },
    });
    await manager.start(OPTIONS);
    await flush();
    // Delays: ~1s, ~2s, ~4s, then capped at 5s, 5s, ...
    await vi.advanceTimersByTimeAsync(1_000 + 2_000 + 4_000);
    const before = connections.length;
    await vi.advanceTimersByTimeAsync(5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(connections.length).toBe(before + 2);
    await manager.stop();
  });

  it("ignores recoverable errors while the socket is still up", async () => {
    const { manager, connections, hooks } = setup();
    await manager.start(OPTIONS);
    await flush();

    connections[0]?.emit("error", { info: "decode failed", exception: new Error("bad frame") });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(connections).toHaveLength(1);
    expect(hooks.onDisconnected).not.toHaveBeenCalled();
    expect(manager.state).toBe("connected");
  });

  it("reconnects on an error that left the socket closed", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();

    const first = connections[0];
    if (first) first.isConnected = false;
    first?.emit("error", new Error("socket died"));
    await flush();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(connections).toHaveLength(2);
  });

  it("does not schedule two reconnects when error and disconnected both fire", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();

    const first = connections[0];
    if (first) first.isConnected = false;
    first?.emit("disconnected", { code: 1006 });
    first?.emit("error", new Error("again"));
    await flush();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(connections).toHaveLength(2);
  });

  it("does not retry fatal errors such as an invalid username", async () => {
    class BadName extends Error {}
    const { manager, connections, prepare, logger } = setup({
      isFatalError: (e) => e instanceof BadName,
    });
    prepare.push((c) => (c.connectError = new BadName("invalid username")));

    await manager.start(OPTIONS);
    await flush();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(manager.state).toBe("failed");
    expect(connections).toHaveLength(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});

describe("ConnectionManager: teardown", () => {
  it("stop() disconnects, clears timers and removes listeners", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();

    await manager.stop();
    expect(connections[0]?.calls.slice(-2)).toEqual(["removeAllListeners", "disconnect"]);
    expect(manager.state).toBe("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stop() also cancels the stability timer", async () => {
    const { manager } = setup();
    await manager.start(OPTIONS);
    await flush();
    expect(vi.getTimerCount()).toBe(1);
    await manager.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stop() cancels a pending reconnect", async () => {
    const { manager, connections } = setup();
    await manager.start(OPTIONS);
    await flush();
    connections[0]?.emit("disconnected", { code: 1006 });
    await flush();
    expect(vi.getTimerCount()).toBe(1);

    await manager.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(connections).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stop() aborts a wait for an offline streamer", async () => {
    const { manager, connections, prepare, logger } = setup();
    prepare.push((c) => (c.live = false));
    await manager.start(OPTIONS);
    await flush();
    expect(manager.state).toBe("waiting-for-live");

    await manager.stop();
    await flush();
    expect(manager.state).toBe("idle");
    expect(connections).toHaveLength(1);
    expect(logger.warn).not.toHaveBeenCalled(); // the abort is not reported as an error
  });

  it("ignores events from a connection that was replaced", async () => {
    const { manager, connections, hooks } = setup();
    await manager.start(OPTIONS);
    await flush();
    const old = connections[0];

    await manager.start({ username: "other" });
    await flush();
    expect(connections).toHaveLength(2);

    old?.emit("disconnected", { code: 1006 });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(connections).toHaveLength(2);
    expect(hooks.onDisconnected).not.toHaveBeenCalled();
  });

  it("is safe to stop twice or before starting", async () => {
    const { manager } = setup();
    await manager.stop();
    await manager.stop();
    expect(manager.state).toBe("idle");
  });
});

describe("ConnectionManager: secrets", () => {
  it("never writes the API key to the logs, even if an error contains it", async () => {
    const { manager, prepare, logger } = setup();
    prepare.push((c) => (c.connectError = new Error("request failed for key SECRET-KEY-123")));

    await manager.start({ username: "streamer", apiKey: "SECRET-KEY-123" });
    await flush();

    const logged = [logger.debug, logger.info, logger.warn, logger.error]
      .flatMap((fn) => fn.mock.calls.map((call) => call[0]))
      .join("\n");
    expect(logged).toContain("[redacted]");
    expect(logged).not.toContain("SECRET-KEY-123");
    await manager.stop();
  });
});
