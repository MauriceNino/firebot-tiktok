import type { EffectType, Trigger } from "@crowbartools/firebot-types";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionState } from "../src/connection/connection-manager";
import { createConnectionVariables } from "../src/connection/variables";
import { type ConnectionControl, createConnectionEffect } from "../src/effects";

function control(state: ConnectionState) {
  return {
    state,
    username: "streamer",
    connect: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    disconnect: vi.fn<() => Promise<void>>(() => Promise.resolve()),
  } satisfies ConnectionControl;
}

type Model = { action?: "connect" | "disconnect" | "toggle" };

function run(effectType: EffectType<Model>, action: Model["action"]) {
  return effectType.onTriggerEvent({
    effect: { id: "e", type: "tiktok:connection", action } as Parameters<
      EffectType<Model>["onTriggerEvent"]
    >[0]["effect"],
    trigger: {} as Trigger,
    sendDataToOverlay: () => undefined,
    abortSignal: new AbortController().signal,
  });
}

describe("connection effect", () => {
  it.each([
    ["toggle", "idle", "connect"],
    ["toggle", "failed", "connect"],
    ["toggle", "connected", "disconnect"],
    ["toggle", "waiting-for-live", "disconnect"],
    ["connect", "idle", "connect"],
    ["connect", "connected", "none"],
    ["disconnect", "reconnecting", "disconnect"],
    ["disconnect", "idle", "none"],
  ] as const)("%s while %s -> %s", async (action, state, expected) => {
    const c = control(state);
    await run(
      createConnectionEffect(() => c),
      action,
    );
    expect(c.connect).toHaveBeenCalledTimes(expected === "connect" ? 1 : 0);
    expect(c.disconnect).toHaveBeenCalledTimes(expected === "disconnect" ? 1 : 0);
  });

  it("does nothing before the plugin is loaded", async () => {
    expect(
      await run(
        createConnectionEffect(() => undefined),
        "connect",
      ),
    ).toBe(false);
  });
});

describe("connection variables", () => {
  const evaluate = (c: ConnectionControl | undefined, handle: string) =>
    createConnectionVariables(() => c)
      .find((v) => v.definition.handle === handle)
      ?.evaluator?.({} as Trigger);

  it("reports the connection state", () => {
    expect(evaluate(control("connected"), "tiktokConnected")).toBe(true);
    expect(evaluate(control("connected"), "tiktokIsLive")).toBe(true);
    expect(evaluate(control("waiting-for-live"), "tiktokConnected")).toBe(true);
    expect(evaluate(control("waiting-for-live"), "tiktokIsLive")).toBe(false);
    expect(evaluate(control("idle"), "tiktokConnectionState")).toBe("disconnected");
    expect(evaluate(control("reconnecting"), "tiktokConnectionState")).toBe("reconnecting");
    expect(evaluate(control("idle"), "tiktokStreamer")).toBe("streamer");
    expect(evaluate(undefined, "tiktokConnected")).toBe(false);
  });
});
