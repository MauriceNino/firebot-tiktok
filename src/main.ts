import firebot, { type Plugin } from "@crowbartools/firebot-types";
import { maybeShowActivityFeedHint } from "./activity-feed-hint";
import {
  createLiveConnection,
  isFatalConnectionError,
  isOfflineConnectionError,
  rateLimitRetryAfterMs,
} from "./connection/live-adapter";
import { createConnectionVariables } from "./connection/variables";
import { createConnectionEffect } from "./effects";
import { tiktokEventSource } from "./events/event-source";
import { tiktokFilters } from "./events/filters";
import { tiktokController, tiktokIntegration } from "./integration";
import {
  DEFAULT_STREAK_IDLE_MS,
  MAX_STREAK_IDLE_MS,
  MIN_STREAK_IDLE_MS,
  streakIdleMsFromSeconds,
} from "./mapping/gift-streaks";
import { TikTokService, type ServiceSettings } from "./service";
import { tiktokVariables } from "./variables";

type Params = {
  username: string;
  eulerApiKey: string;
  showInChatFeed: boolean;
  disabledEvents: string[];
  giftStreakTimeoutSeconds: number;
};

let service: TikTokService | undefined;
const getService = () => service;

const integration = () => tiktokController;

function toSettings(params: Partial<Params>): ServiceSettings {
  return {
    username: params.username ?? "",
    apiKey: params.eulerApiKey ?? "",
    showInChatFeed: params.showInChatFeed ?? true,
    disabledEvents: Array.isArray(params.disabledEvents) ? params.disabledEvents : [],
    giftStreakTimeoutMs: streakIdleMsFromSeconds(params.giftStreakTimeoutSeconds),
  };
}

const plugin: Plugin<Params> = {
  manifest: {
    name: "TikTok LIVE",
    description:
      "Unofficial connector that brings TikTok LIVE chat and events into Firebot. Not affiliated with TikTok or ByteDance.",
    icon: { type: "font-awesome", name: "fa-tv", color: "#fe2c55" },
    version: __PLUGIN_VERSION__,
    author: "MauriceNino",
    repo: "https://github.com/MauriceNino/firebot-tiktok",
    minimumFirebotVersion: { major: 5, minor: 67 },
  },
  parametersSchema: [
    {
      name: "username",
      type: "string",
      default: "",
      title: "TikTok username",
      description: "The TikTok account to connect to, without the @.",
    },
    {
      name: "eulerApiKey",
      type: "password",
      default: "",
      title: "Euler Stream API key (optional)",
      description:
        "Raises the rate limits of the Euler Stream sign server. Leave empty to use the free community limits.",
    },
    {
      name: "showInChatFeed",
      type: "boolean",
      default: true,
      title: "Show TikTok chat in the dashboard chat feed",
      description:
        "Adds TikTok chat messages (with avatar, badges and a TikTok badge) to Firebot's dashboard chat window. Turn off to only receive them as events.",
    },
    {
      name: "disabledEvents",
      type: "multiselect",
      default: [],
      title: "Turned-off events",
      description:
        "TikTok events that should NOT fire in Firebot, e.g. busy ones like Like or Viewer Joined you don't use. Everything not selected here fires.",
      settings: {
        options: tiktokEventSource.events.map((event) => ({ id: event.id, name: event.name })),
      },
    },
    {
      name: "giftStreakTimeoutSeconds",
      type: "number",
      default: DEFAULT_STREAK_IDLE_MS / 1000,
      title: "Gift streak timeout (seconds)",
      description: `If TikTok never reports the end of a gift streak, the Gift event fires after this many seconds without a new update. Lower = faster alerts, but a slow streak may then fire twice. ${MIN_STREAK_IDLE_MS / 1000}-${MAX_STREAK_IDLE_MS / 1000}, default ${DEFAULT_STREAK_IDLE_MS / 1000}.`,
      validation: { min: MIN_STREAK_IDLE_MS / 1000, max: MAX_STREAK_IDLE_MS / 1000 },
    },
  ],
  registers: {
    eventSources: [tiktokEventSource],
    integrations: [tiktokIntegration],
    variables: [...tiktokVariables, ...createConnectionVariables(getService)],
    effects: [createConnectionEffect(getService)],
    filters: tiktokFilters,
  },
  onLoad: async (context) => {
    service = new TikTokService({
      factory: createLiveConnection,
      logger: firebot.logger,
      trigger: (sourceId, eventId, meta) => firebot.events.trigger(sourceId, eventId, meta),
      isFatalError: isFatalConnectionError,
      isOfflineError: isOfflineConnectionError,
      getRetryAfterMs: rateLimitRetryAfterMs,
      notify: (notification) => firebot.notifications.add(notification),
      onConnectionChange: (connected) => integration().setConnected(connected),
      sendToChatFeed: (item) => firebot.frontendCommunicator.send("chat:new-chat-feed-item", item),
    });
    integration().bind({
      connect: async () => service?.connect(),
      disconnect: async () => service?.disconnect(),
    });
    firebot.logger.info("TikTok LIVE plugin loaded.");
    void maybeShowActivityFeedHint({
      getAllowedEvents: () => firebot.settings.getSetting("AllowedActivityEvents"),
      getJson: (key) => firebot.storage.getJson(key),
      setJson: (key, value) => firebot.storage.setJson(key, value),
      notify: (notification) => firebot.notifications.add(notification),
      logger: firebot.logger,
    });
    await service.configure(toSettings(context.parameters));
  },
  onParameterUpdate: async (context) => {
    await service?.configure(toSettings(context.parameters));
  },
  onUnload: async () => {
    const current = service;
    service = undefined;
    integration().bind(undefined);
    await current?.dispose();
    firebot.logger.info("TikTok LIVE plugin unloaded.");
  },
};

export default plugin;
