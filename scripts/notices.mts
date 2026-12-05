// Builds the third-party license notice block that the build embeds at the top
// of dist/*.js, from the production dependency tree (everything that can end up
// in the bundle). Fails the build on licenses outside the AGPL-compatible allowlist.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** Licenses compatible with distributing this plugin under AGPL-3.0-only. */
const ALLOWED = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0", // compatible with GPLv3/AGPLv3 (not with GPLv2)
  "0BSD",
  "CC0-1.0",
  "AGPL-3.0-only",
]);

interface PnpmLicenseEntry {
  name: string;
  versions: string[];
  paths: string[];
  license: string;
  homepage?: string;
  author?: string;
}

interface NoticePackage {
  name: string;
  version: string;
  license: string;
  homepage: string | undefined;
  author: string | undefined;
  text: string | undefined;
}

function findLicenseFile(dir: string): string | undefined {
  const files = readdirSync(dir);
  const match = files.find((f) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(f));
  return match ? path.join(dir, match) : undefined;
}

/**
 * Builds the license notice block that is embedded at the top of the bundled
 * plugin file. Throws if a production dependency has a license outside the
 * AGPL-compatible allowlist.
 */
export function buildNotices(): string {
  const raw = execFileSync("pnpm", ["licenses", "list", "--prod", "--json"], {
    encoding: "utf-8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const byLicense = JSON.parse(raw.slice(raw.indexOf("{"))) as Record<string, PnpmLicenseEntry[]>;

  const packages: NoticePackage[] = [];
  const problems: string[] = [];
  for (const [license, entries] of Object.entries(byLicense)) {
    const ids = license
      .split(/[\s()]+|\bAND\b|\bOR\b/)
      .filter((t) => t && t !== "AND" && t !== "OR");
    const unknown = ids.filter((id) => !ALLOWED.has(id));
    for (const entry of entries) {
      if (unknown.length > 0) {
        problems.push(`${entry.name}@${entry.versions.join(",")}: ${license}`);
      }
      entry.versions.forEach((version, i) => {
        const dir = entry.paths[i] ?? entry.paths[0];
        const file = dir && existsSync(dir) ? findLicenseFile(dir) : undefined;
        packages.push({
          name: entry.name,
          version,
          license,
          homepage: entry.homepage,
          author: entry.author,
          text: file ? readFileSync(file, "utf-8").trim() : undefined,
        });
      });
    }
  }

  if (problems.length > 0) {
    console.error("Dependencies with licenses outside the allowlist:\n  " + problems.join("\n  "));
    process.exit(1);
  }

  packages.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

  const rule = "=".repeat(78);
  const out = [
    "firebot-plugin-tiktok-live (TikTok LIVE for Firebot) - unofficial, not affiliated with TikTok or ByteDance.",
    "Licensed under AGPL-3.0-only. Source: https://github.com/MauriceNino/firebot-tiktok",
    "(the exact tag and commit of each release are on its GitHub Release page).",
    "",
    "This file bundles the third-party packages listed below, each used under its own",
    "license, reproduced here. tiktok-live-connector and tiktok-live-proto, which do",
    "most of the work, are AGPL-3.0-only with additional permissions and restrictions",
    "(sections 18-21 of their license, included in full below).",
    "",
    "Summary",
    "-------",
    ...packages.map((p) => `${p.name}@${p.version}  ${p.license}`),
    "",
  ];
  for (const p of packages) {
    out.push(rule, `${p.name}@${p.version}`, `License: ${p.license}`);
    if (p.author) out.push(`Author: ${p.author}`);
    if (p.homepage) out.push(`Homepage: ${p.homepage}`);
    out.push(
      rule,
      "",
      p.text ??
        `(The published package ships no license file. Its package.json declares ${p.license}; see the homepage for the license terms.)`,
      "",
    );
  }
  // `/*!` keeps the comment through minification; `*/` inside must not end it early.
  return `/*!\n${out.join("\n").replaceAll("*/", "* /")}\n*/\n`;
}
