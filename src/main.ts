import firebot, { type Plugin } from "@crowbartools/firebot-types";
import {
  createLiveConnection,
  isFatalConnectionError,
  rateLimitRetryAfterMs,
} from "./connection/live-adapter";
import { tiktokEventSource } from "./events/event-source";
import { giftCountFilter, giftDiamondsFilter, giftNameFilter } from "./events/filters";
import { TikTokService, type ServiceSettings } from "./service";
import { tiktokVariables } from "./variables";

type Params = {
  username: string;
  autoConnect: boolean;
  eulerApiKey: string;
};

let service: TikTokService | undefined;

function toSettings(params: Partial<Params>): ServiceSettings {
  return {
    username: params.username ?? "",
    autoConnect: params.autoConnect ?? true,
    apiKey: params.eulerApiKey ?? "",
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
      name: "autoConnect",
      type: "boolean",
      default: true,
      useSwitch: true,
      title: "Connect to TikTok LIVE",
      description:
        "On: connect now, when Firebot starts and whenever these settings change. Off: disconnect and stay disconnected.",
    },
    {
      name: "eulerApiKey",
      type: "password",
      default: "",
      title: "Euler Stream API key (optional)",
      description:
        "Raises the rate limits of the Euler Stream sign server. Leave empty to use the free community limits.",
    },
  ],
  registers: {
    eventSources: [tiktokEventSource],
    variables: tiktokVariables,
    filters: [giftDiamondsFilter, giftCountFilter, giftNameFilter],
  },
  onLoad: async (context) => {
    service = new TikTokService({
      factory: createLiveConnection,
      logger: firebot.logger,
      trigger: (sourceId, eventId, meta) => firebot.events.trigger(sourceId, eventId, meta),
      isFatalError: isFatalConnectionError,
      getRetryAfterMs: rateLimitRetryAfterMs,
    });
    firebot.logger.info("TikTok LIVE plugin loaded.");
    await service.configure(toSettings(context.parameters));
  },
  onParameterUpdate: async (context) => {
    await service?.configure(toSettings(context.parameters));
  },
  onUnload: async () => {
    const current = service;
    service = undefined;
    await current?.dispose();
    firebot.logger.info("TikTok LIVE plugin unloaded.");
  },
};

export default plugin;
