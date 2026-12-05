import { readFileSync } from "node:fs";
import { defineConfig } from "tsdown";
import { buildNotices } from "./scripts/notices.mts";

const { pluginOutputName } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf-8"),
) as { pluginOutputName: string };

export default defineConfig({
  // One self-contained file named after `pluginOutputName` in package.json.
  entry: { [pluginOutputName]: "./src/main.ts" },
  outDir: "./dist",
  platform: "node",
  // Firebot loads plugins with require(), so the bundle must be CJS.
  format: "cjs",
  // Firebot expects a plain `.js` file.
  outExtensions: () => ({ js: ".js" }),
  clean: true,
  outputOptions: { codeSplitting: false },
  unbundle: false,
  // Minify but keep names: Firebot reads the plugin object's function names.
  minify: { mangle: false, compress: true },
  deps: {
    // Provided by Firebot at runtime (the `firebot` API object), never bundled.
    neverBundle: ["@crowbartools/firebot-types"],
    alwaysBundle: [/./],
    onlyBundle: false,
  },
  // Third-party license notices travel inside the single deliverable file.
  banner: { js: buildNotices() },
  // Plugin version: injected from the release tag by the release workflow.
  define: { __PLUGIN_VERSION__: JSON.stringify(process.env["PLUGIN_VERSION"] ?? "0.0.0-dev") },
  dts: false,
  loader: { ".html": "text" },
});
