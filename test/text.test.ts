import { describe, expect, it } from "vitest";
import { escapeHtml, sanitizeText } from "../src/mapping/text";

describe("sanitizeText", () => {
  it("replaces control characters and newlines with spaces", () => {
    expect(sanitizeText("a\nb\tc\u0000d", 100)).toBe("a b c d");
  });

  it("strips bidi override characters used for spoofing", () => {
    expect(sanitizeText("abc‮def⁦ghi", 100)).toBe("abc def ghi");
  });

  it("keeps emoji and non-latin text intact", () => {
    expect(sanitizeText("こんにちは 👨‍👩‍👧", 100)).toBe("こんにちは 👨‍👩‍👧");
  });

  it("truncates by code point, never splitting an emoji", () => {
    const out = sanitizeText("😀".repeat(10), 5);
    expect(Array.from(out)).toHaveLength(5);
    expect(out.endsWith("…")).toBe(true);
  });

  it("leaves markup as plain text (escaping is a separate step)", () => {
    expect(sanitizeText("<img src=x onerror=alert(1)>", 100)).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("escapeHtml", () => {
  it("escapes every HTML-significant character", () => {
    expect(escapeHtml(`<img src="x" onerror='a&b'>`)).toBe(
      "&lt;img src=&quot;x&quot; onerror=&#39;a&amp;b&#39;&gt;",
    );
  });
});
