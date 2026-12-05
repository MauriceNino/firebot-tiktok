import { InvalidUniqueIdError, SignConfig, SignatureRateLimitError } from "tiktok-live-connector";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EULER_BASE_URL,
  createLiveConnection,
  isFatalConnectionError,
  rateLimitRetryAfterMs,
} from "../src/connection/live-adapter";

// Constructing a connection performs no network I/O, so these use the real library.

/** What the library's cached Euler client would send as headers. */
function clientHeaders(): Record<string, string> {
  const client = SignConfig.cachedInstance as unknown as {
    configuration: { baseOptions: { headers: Record<string, string> } };
  };
  return client.configuration.baseOptions.headers;
}

beforeEach(() => {
  delete SignConfig.apiKey;
  delete SignConfig.cachedInstance;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Euler signer configuration", () => {
  it("sends the configured API key", () => {
    createLiveConnection({ username: "someone", apiKey: "key-1" });
    expect(clientHeaders()["X-Api-Key"]).toBe("key-1");
  });

  it("applies a changed key without a restart (stale cached client is replaced)", () => {
    createLiveConnection({ username: "someone", apiKey: "key-1" });
    const first = SignConfig.cachedInstance;
    createLiveConnection({ username: "someone", apiKey: "key-2" });
    expect(SignConfig.cachedInstance).not.toBe(first);
    expect(clientHeaders()["X-Api-Key"]).toBe("key-2");
  });

  it("really stops sending the key once the user removes it", () => {
    createLiveConnection({ username: "someone", apiKey: "key-1" });
    createLiveConnection({ username: "someone" });
    expect(clientHeaders()["X-Api-Key"]).toBeUndefined();
  });

  it("ignores a SIGN_API_KEY from the environment when no key is configured", () => {
    vi.stubEnv("SIGN_API_KEY", "env-key");
    SignConfig.apiKey = "env-key";
    createLiveConnection({ username: "someone" });
    expect(clientHeaders()["X-Api-Key"]).toBeUndefined();
  });

  it("refuses to be redirected by SIGN_API_URL", () => {
    vi.stubEnv("SIGN_API_URL", "https://evil.example");
    SignConfig.basePath = "https://evil.example";
    createLiveConnection({ username: "someone", apiKey: "key" });
    expect(SignConfig.basePath).toBe(EULER_BASE_URL);
  });
});

describe("connection wrapper", () => {
  it("exposes the narrow interface and starts disconnected", () => {
    const connection = createLiveConnection({ username: "@Someone" });
    expect(connection.isConnected).toBe(false);
    expect("connect" in connection && "fetchIsLive" in connection).toBe(true);
  });

  it("treats only an invalid username as fatal", () => {
    expect(isFatalConnectionError(new Error("network down"))).toBe(false);
    expect(isFatalConnectionError(new InvalidUniqueIdError("bad"))).toBe(true);
  });
});

describe("rateLimitRetryAfterMs", () => {
  const limited = (headers: Record<string, unknown>) =>
    new SignatureRateLimitError(undefined, "Too many connections.", { headers });

  it("returns the server's Retry-After in milliseconds", () => {
    expect(rateLimitRetryAfterMs(limited({ "retry-after": "12" }))).toBe(12_000);
  });

  it("returns undefined when the header is missing", () => {
    expect(rateLimitRetryAfterMs(limited({}))).toBeUndefined();
  });

  it("returns undefined for other errors", () => {
    expect(rateLimitRetryAfterMs(new Error("nope"))).toBeUndefined();
    expect(rateLimitRetryAfterMs("x")).toBeUndefined();
  });
});
