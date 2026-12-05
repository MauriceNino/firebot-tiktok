/** Maximum lengths for viewer-supplied strings that reach Firebot. */
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_NAME_LENGTH = 100;

/**
 * Characters that must never reach Firebot from viewer text: C0/C1 control
 * characters (including newlines, which would break log lines and feed rows)
 * and Unicode bidi override/isolate characters used for spoofing.
 */
function isUnsafeCodePoint(cp: number): boolean {
  return (
    cp <= 0x1f ||
    (cp >= 0x7f && cp <= 0x9f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069) ||
    cp === 0x200e ||
    cp === 0x200f ||
    cp === 0x061c ||
    cp === 0xfeff
  );
}

/**
 * Normalizes untrusted viewer text to a bounded, single-line plain string.
 * The result is still plain text: it is NOT HTML-safe. Use {@link escapeHtml}
 * wherever the text could be interpreted as markup.
 */
export function sanitizeText(value: string, maxLength: number): string {
  let out = "";
  for (const ch of value) {
    out += isUnsafeCodePoint(ch.codePointAt(0) ?? 0) ? " " : ch;
  }
  out = out.replace(/ {2,}/g, " ").trim();
  const chars = Array.from(out);
  return chars.length > maxLength ? `${chars.slice(0, maxLength - 1).join("")}…` : out;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

/** Escapes text for safe inclusion in HTML (activity feed, overlays). */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}
