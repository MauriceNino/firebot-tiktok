/**
 * Defensive accessors for payloads coming off the wire. TikTok's protocol is
 * reverse-engineered, so any nested message can be absent or have an
 * unexpected type; mappers must never throw because of that.
 */

export function pick(source: unknown, ...path: string[]): unknown {
  let current: unknown = source;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    current = Reflect.get(current, key) as unknown;
  }
  return current;
}

/** IDs stay strings so 64-bit identifiers keep their precision. */
export function asId(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "bigint" || (typeof value === "number" && Number.isFinite(value))) {
    return String(value);
  }
  return "";
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Only https URLs are passed on; the payload is untrusted. */
export function firstHttpsUrl(image: unknown): string | undefined {
  const urls = pick(image, "urlList");
  if (!Array.isArray(urls)) {
    return undefined;
  }
  return urls.find((u): u is string => typeof u === "string" && u.startsWith("https://"));
}

export function asCount(value: unknown): number {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" || typeof value === "bigint"
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}
