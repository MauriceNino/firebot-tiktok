import type { EffectType } from "@crowbartools/firebot-types";
import type { ConnectionState } from "./connection/connection-manager";

export type ConnectionAction = "connect" | "disconnect" | "toggle";

interface ConnectionEffectModel {
  action?: ConnectionAction;
}

/** What the connection effect and variables need from the service. */
export interface ConnectionControl {
  readonly state: ConnectionState;
  readonly username: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

/** States in which the plugin is trying to be, or is, connected. */
export function isActive(state: ConnectionState): boolean {
  return state !== "idle" && state !== "failed";
}

/** Connects to, disconnects from, or toggles the TikTok LIVE connection. */
export function createConnectionEffect(
  getControl: () => ConnectionControl | undefined,
): EffectType<ConnectionEffectModel> {
  return {
    definition: {
      id: "tiktok:connection",
      name: "TikTok: Connect / Disconnect",
      description:
        "Connects to or disconnects from the TikTok LIVE stream configured in the plugin, like the toggle in the Connection Panel.",
      icon: "fad fa-plug",
      categories: ["integrations", "firebot control"],
    },
    optionsTemplate: `
      <eos-container header="Action">
        <select class="form-control" ng-model="effect.action">
          <option value="connect">Connect</option>
          <option value="disconnect">Disconnect</option>
          <option value="toggle">Toggle (connect if disconnected, else disconnect)</option>
        </select>
      </eos-container>
    `,
    // Firebot runs this in its UI and serializes it: keep it self-contained.
    optionsController: ($scope) => {
      if (!$scope.effect.action) {
        $scope.effect.action = "toggle";
      }
    },
    getDefaultLabel: (effect) =>
      effect.action === "connect"
        ? "Connect"
        : effect.action === "disconnect"
          ? "Disconnect"
          : "Toggle",
    onTriggerEvent: async ({ effect }) => {
      const control = getControl();
      if (!control) {
        return false;
      }
      const action = effect.action ?? "toggle";
      const connect = action === "connect" || (action === "toggle" && !isActive(control.state));
      // Don't restart a connection that is already up or on its way.
      if (connect && !isActive(control.state)) {
        await control.connect();
      } else if (!connect && isActive(control.state)) {
        await control.disconnect();
      }
      return true;
    },
  };
}
