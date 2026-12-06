import type {
  Integration,
  IntegrationController,
  IntegrationData,
} from "@crowbartools/firebot-types";
import { EventEmitter } from "node:events";

export const INTEGRATION_ID = "tiktok-live";

/** What the integration needs from the plugin; wired up in `main.ts`. */
export interface IntegrationHandlers {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

/**
 * Makes the plugin show up in Firebot's connections panel with a connect /
 * disconnect toggle. Firebot reads `connected` and listens for the
 * `connected` / `disconnected` events to draw the toggle's state.
 */
export class TikTokIntegration extends EventEmitter implements IntegrationController {
  connected = false;
  private handlers: IntegrationHandlers | undefined;

  bind(handlers: IntegrationHandlers | undefined): void {
    this.handlers = handlers;
  }

  init(_linked: boolean, _data: IntegrationData): void {
    // There is nothing to link (no account, no login), but Firebot only offers
    // the connection toggle for linked integrations and starts every
    // integration unlinked. Firebot passes this very definition object on to
    // its UI, so mark it linked here instead of asking the user to click Link.
    Object.assign(tiktokIntegration.definition, { linked: true });
  }

  /**
   * Firebot only enables the connection toggle for linked integrations and
   * calls this when the user clicks "Link". There is no account to link, but
   * without the method Firebot's link attempt throws and the integration stays
   * unlinked.
   */
  async connect(): Promise<void> {
    await this.handlers?.connect();
  }

  async disconnect(): Promise<void> {
    await this.handlers?.disconnect();
  }

  /** Mirrors the real connection state into Firebot's toggle. */
  setConnected(connected: boolean): void {
    if (this.connected === connected) {
      return;
    }
    this.connected = connected;
    this.emit(connected ? "connected" : "disconnected", INTEGRATION_ID);
  }
}

export const tiktokController = new TikTokIntegration();

export const tiktokIntegration: Integration = {
  definition: {
    id: INTEGRATION_ID,
    name: "TikTok LIVE",
    description: "Connect to or disconnect from the TikTok LIVE stream configured in the plugin.",
    connectionToggle: true,
    configurable: false,
    linkType: "none",
    settingCategories: {},
  },
  integration: tiktokController,
};
