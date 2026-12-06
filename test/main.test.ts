import type { EventFilter, ReplaceVariable } from "@crowbartools/firebot-types";
import { describe, expect, it, vi } from "vitest";

vi.mock("@crowbartools/firebot-types", () => ({
  default: {
    logger: {
      debug: vi.fn<() => void>(),
      info: vi.fn<() => void>(),
      warn: vi.fn<() => void>(),
      error: vi.fn<() => void>(),
    },
    // Echo the config back so the tests can inspect what would be registered.
    factories: {
      variables: { createEventDataVariable: (config: unknown) => config },
      eventFilters: {
        createNumberFilter: (config: unknown) => config,
        createTextFilter: (config: unknown) => config,
      },
    },
  },
}));

import plugin from "../src/main";

type Factory<T> = () => T;

describe("plugin definition", () => {
  it("exposes manifest, parameters and lifecycle hooks", () => {
    expect(plugin.manifest.name).toBe("TikTok LIVE");
    expect(plugin.manifest.minimumFirebotVersion).toEqual({ major: 5, minor: 67 });
    expect(plugin.parametersSchema?.map((p) => p.name)).toEqual([
      "username",
      "eulerApiKey",
      "showInChatFeed",
      "disabledEvents",
      "giftStreakTimeoutSeconds",
    ]);
    expect(plugin.onLoad).toBeTypeOf("function");
    expect(plugin.onUnload).toBeTypeOf("function");
    expect(plugin.onParameterUpdate).toBeTypeOf("function");
  });

  it("offers every event in the turned-off events list, none selected by default", () => {
    const param = plugin.parametersSchema?.find((p) => p.name === "disabledEvents") as
      | { default: string[]; settings: { options: Array<{ id: string }> } }
      | undefined;
    expect(param?.default).toEqual([]);
    const source = (plugin.registers?.eventSources ?? [])[0] as { events: Array<{ id: string }> };
    expect(param?.settings.options.map((o) => o.id)).toEqual(source.events.map((e) => e.id));
  });

  it("stores the API key in a password field with an empty default", () => {
    const key = plugin.parametersSchema?.find((p) => p.name === "eulerApiKey");
    expect(key?.type).toBe("password");
    expect(key?.default).toBe("");
  });

  it("registers one `tiktok` event source with all events", () => {
    const sources = plugin.registers?.eventSources ?? [];
    expect(sources).toHaveLength(1);
    const source = sources[0] as { id: string; events: Array<{ id: string }> };
    expect(source.id).toBe("tiktok");
    expect(source.events.map((e) => e.id).sort()).toEqual(
      [
        "chat-message",
        "connected",
        "disconnected",
        "follow",
        "gift",
        "gift-streak",
        "like",
        "member-join",
        "share",
        "stream-end",
        "viewer-count",
        "subscribe",
        "super-fan",
        "emote",
        "question",
        "poll-start",
        "poll-update",
        "poll-end",
        "message-pinned",
        "message-deleted",
        "battle-start",
        "battle-update",
        "battle-end",
        "goal-update",
      ].sort(),
    );
  });

  it("scopes every event variable to tiktok events only", () => {
    const factories = (plugin.registers?.variables ?? []).filter(
      (v): v is Factory<ReplaceVariable> => typeof v === "function",
    );
    const configs = factories.map((f) => f() as unknown as { handle: string; events: string[] });
    const handles = configs.map((c) => c.handle);
    expect(handles).toEqual(
      expect.arrayContaining([
        "tiktokUsername",
        "tiktokDisplayName",
        "tiktokMessage",
        "tiktokMessageHtml",
        "tiktokDisplayNameHtml",
        "tiktokGiftName",
        "tiktokGiftCount",
        "tiktokDiamonds",
        "tiktokViewerCount",
      ]),
    );
    expect(new Set(handles).size).toBe(handles.length);
    for (const config of configs) {
      expect(config.handle.startsWith("tiktok")).toBe(true);
      expect(config.events.length).toBeGreaterThan(0);
      expect(config.events.every((e) => e.startsWith("tiktok:"))).toBe(true);
    }
  });

  it("offers a diamonds filter on the gift event", () => {
    const factories = (plugin.registers?.filters ?? []) as Array<Factory<EventFilter>>;
    const configs = factories.map(
      (f) =>
        f() as unknown as { id: string; eventMetaKey: string; events: Array<{ eventId: string }> },
    );
    const diamonds = configs.find((c) => c.id === "tiktok:gift-diamonds");
    expect(diamonds?.eventMetaKey).toBe("tiktokDiamonds");
    expect(diamonds?.events).toEqual([
      { eventSourceId: "tiktok", eventId: "gift" },
      { eventSourceId: "tiktok", eventId: "gift-streak" },
    ]);
  });

  it("offers a case-insensitive gift name filter", () => {
    const factories = (plugin.registers?.filters ?? []) as Array<Factory<EventFilter>>;
    const configs = factories.map(
      (f) => f() as unknown as { id: string; eventMetaKey: string; caseInsensitive?: boolean },
    );
    const name = configs.find((c) => c.id === "tiktok:gift-name");
    expect(name?.eventMetaKey).toBe("tiktokGiftName");
    expect(name?.caseInsensitive).toBe(true);
  });

  it("filters by viewer role with is / is not", async () => {
    const factories = (plugin.registers?.filters ?? []) as Array<Factory<EventFilter>>;
    const role = factories.map((f) => f()).find((f) => f.id === "tiktok:viewer-role");
    expect(role?.valueType).toBe("preset");
    const presets = (await role?.presetValues?.()) ?? [];
    expect(presets.map((p) => p.value)).toContain("moderator");
    const data = (meta: Record<string, unknown>) => ({
      eventSourceId: "tiktok",
      eventId: "chat-message",
      eventMeta: meta,
    });
    const is = { type: "tiktok:viewer-role", comparisonType: "is" as const, value: "moderator" };
    const isNot = { ...is, comparisonType: "is not" as const };
    expect(await role?.predicate(is, data({ tiktokIsModerator: true }))).toBe(true);
    expect(await role?.predicate(is, data({ tiktokIsModerator: false }))).toBe(false);
    expect(await role?.predicate(isNot, data({}))).toBe(true);
    expect(await role?.predicate({ ...is, value: "toString" }, data({}))).toBe(false);
  });

  it("registers unique filters, each scoped to tiktok events", () => {
    const factories = (plugin.registers?.filters ?? []) as Array<Factory<EventFilter>>;
    const configs = factories.map(
      (f) => f() as unknown as { id: string; events: Array<{ eventSourceId: string }> },
    );
    const ids = configs.map((c) => c.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "tiktok:username",
        "tiktok:display-name",
        "tiktok:message",
        "tiktok:like-count",
        "tiktok:viewer-count",
        "tiktok:fan-club-level",
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const config of configs) {
      expect(config.events.length).toBeGreaterThan(0);
      expect(config.events.every((e) => e.eventSourceId === "tiktok")).toBe(true);
    }
  });

  it("registers global connection variables and the connection effect", () => {
    const globals = (plugin.registers?.variables ?? []).filter(
      (v): v is ReplaceVariable => typeof v !== "function",
    );
    const handles = globals.map((v) => v.definition.handle);
    expect(handles).toEqual(
      expect.arrayContaining(["tiktokConnected", "tiktokIsLive", "tiktokConnectionState"]),
    );
    const factoryHandles = (plugin.registers?.variables ?? [])
      .filter((v): v is Factory<ReplaceVariable> => typeof v === "function")
      .map((f) => (f() as unknown as { handle: string }).handle);
    const all = [...handles, ...factoryHandles];
    expect(new Set(all).size).toBe(all.length);

    const effects = (plugin.registers?.effects ?? []) as Array<{ definition: { id: string } }>;
    expect(effects.map((e) => e.definition.id)).toEqual(["tiktok:connection"]);
  });

  it("does not need connect/disconnect buttons or frontend listeners", () => {
    const types: string[] = plugin.parametersSchema?.map((p) => p.type) ?? [];
    expect(types).not.toContain("button");
    expect(plugin.registers?.frontendListeners).toBeUndefined();
  });
});
