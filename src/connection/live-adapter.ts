import {
  InvalidUniqueIdError,
  SignConfig,
  SignatureRateLimitError,
  TikTokLiveConnection,
  UserOfflineError,
} from "tiktok-live-connector";
import type { ConnectionFactory } from "./types";

/** The only sign server this plugin talks to. */
export const EULER_BASE_URL = "https://api.eulerstream.com";

/**
 * The library keeps its Euler Stream settings in a process-wide object, caches
 * the HTTP client built from it on first use, and reads `SIGN_API_KEY` /
 * `SIGN_API_URL` from the environment. Left alone that means:
 *  - changing or clearing the API key would not apply until Firebot restarts,
 *  - a stray environment variable could silently supply a key or redirect the
 *    signing requests somewhere else.
 * So every connection sets the config explicitly and drops the cached client.
 */
export function configureSigner(apiKey: string | undefined): void {
  if (apiKey) {
    SignConfig.apiKey = apiKey;
  } else {
    delete SignConfig.apiKey;
  }
  if (process.env["SIGN_API_URL"]) {
    SignConfig.basePath = EULER_BASE_URL;
  }
  // The client constructor copies the key into this shared header object and
  // never removes it, so a previously configured key would keep being sent.
  Reflect.deleteProperty(SignConfig.baseOptions.headers, "X-Api-Key");
  delete SignConfig.cachedInstance;
}

/**
 * Wraps `tiktok-live-connector` behind the narrow `LiveConnection` interface.
 * This is the only module that touches the library at runtime.
 *
 * No chat sending, no session cookies, no `authenticateWs`: v1 is read-only,
 * so nothing but the optional Euler Stream API key is ever sent to the signer.
 */
export const createLiveConnection: ConnectionFactory = ({ username, apiKey }) => {
  configureSigner(apiKey);
  const connection = new TikTokLiveConnection(username, apiKey ? { signApiKey: apiKey } : {});

  return {
    get isConnected() {
      return connection.isConnected;
    },
    on(event, handler) {
      // Our event names are the library's string values; its typed-emitter
      // overloads can't express a union of them in one call.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      (connection as unknown as { on(e: string, h: (p: unknown) => void): void }).on(
        event,
        handler,
      );
    },
    removeAllListeners() {
      connection.removeAllListeners();
    },
    connect: () => connection.connect(),
    disconnect: () => connection.disconnect(),
    fetchIsLive: () => connection.fetchIsLive(),
  };
};

/** The streamer is not live (the stream ended between the live check and connecting). */
export function isOfflineConnectionError(error: unknown): boolean {
  return error instanceof UserOfflineError;
}

/** Errors that no amount of retrying will fix. */
export function isFatalConnectionError(error: unknown): boolean {
  return error instanceof InvalidUniqueIdError;
}

/**
 * How long the sign server asked us to wait, in milliseconds, if the error is
 * a rate limit that carries a usable `Retry-After`. `retryAfter` is already in
 * milliseconds in the library, and 0 when the header was absent.
 */
export function rateLimitRetryAfterMs(error: unknown): number | undefined {
  return error instanceof SignatureRateLimitError && error.retryAfter > 0
    ? error.retryAfter
    : undefined;
}
