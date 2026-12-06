import type { ReplaceVariable } from "@crowbartools/firebot-types";
import { type ConnectionControl, isActive } from "../effects";

type ControlAccessor = () => ConnectionControl | undefined;

/** Global variables describing the TikTok LIVE connection. */
export function createConnectionVariables(getControl: ControlAccessor): ReplaceVariable[] {
  return [
    {
      definition: {
        handle: "tiktokConnected",
        description:
          "true while the TikTok LIVE connection is switched on: connected, waiting for the stream to start, or reconnecting. Matches the Connection Panel toggle.",
        categories: ["integrations"],
        possibleDataOutput: ["bool"],
      },
      evaluator: () => {
        const control = getControl();
        return control ? isActive(control.state) : false;
      },
    },
    {
      definition: {
        handle: "tiktokIsLive",
        description:
          "true while the plugin is connected to a TikTok stream that is live. false while waiting for the streamer to go live, reconnecting or disconnected.",
        categories: ["integrations"],
        possibleDataOutput: ["bool"],
      },
      evaluator: () => getControl()?.state === "connected",
    },
    {
      definition: {
        handle: "tiktokConnectionState",
        description:
          "The state of the TikTok LIVE connection: disconnected, connecting, waiting-for-live, connected, reconnecting or failed.",
        categories: ["integrations", "text"],
        possibleDataOutput: ["text"],
      },
      evaluator: () => {
        const state = getControl()?.state ?? "idle";
        return state === "idle" ? "disconnected" : state;
      },
    },
    {
      definition: {
        handle: "tiktokStreamer",
        description: "The TikTok username configured in the plugin (without @).",
        categories: ["integrations", "text"],
        possibleDataOutput: ["text"],
      },
      evaluator: () => getControl()?.username ?? "",
    },
  ];
}
