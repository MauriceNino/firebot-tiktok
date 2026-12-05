const REDACTED = "[redacted]";

/** Replaces every occurrence of each secret in `text`. */
export function redact(text: string, secrets: readonly (string | undefined)[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) {
      out = out.split(secret).join(REDACTED);
    }
  }
  return out;
}

/**
 * Turns anything thrown (or the library's `{ info, exception }` error payload)
 * into a short single-line string. Only the name and message are used, never
 * the whole object, because HTTP client errors can embed request headers.
 */
export function describeError(
  error: unknown,
  secrets: readonly (string | undefined)[] = [],
): string {
  let text: string;
  if (error instanceof Error) {
    text = `${error.name}: ${error.message}`;
  } else if (typeof error === "object" && error !== null) {
    const info = (error as { info?: unknown }).info;
    const exception = (error as { exception?: unknown }).exception;
    const parts = [
      typeof info === "string" ? info : "",
      exception instanceof Error ? `${exception.name}: ${exception.message}` : "",
    ].filter(Boolean);
    text = parts.join(" - ") || "Unknown error";
  } else {
    text = typeof error === "string" ? error : "Unknown error";
  }
  return redact(text.replace(/\s+/g, " ").trim(), secrets);
}
