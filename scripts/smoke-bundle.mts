/* oxlint-disable no-underscore-dangle -- Module._load is the supported hook for stubbing a require */
// Loads the built single-file plugin the way Firebot does (CommonJS require)
// and checks the properties Firebot relies on. Run after `pnpm build`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";

/** The parts of the plugin object this check touches. */
interface BuiltPlugin {
  manifest: { name: string; version: string };
  registers: { eventSources: unknown[] };
  [hook: string]: unknown;
}

// `Module._load` is internal, so it is missing from the Node typings.
const moduleInternals = Module as unknown as {
  _load: (request: string, ...rest: unknown[]) => unknown;
};

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8")) as {
  pluginOutputName: string;
};
const bundlePath = path.resolve("dist", `${pkg.pluginOutputName}.js`);
const source = readFileSync(bundlePath, "utf-8");

// 1. The bundle may only `require` Node built-ins, the Firebot-provided types
//    package, and the optional native add-ons that `ws`/`debug` probe for.
const OPTIONAL = new Set(["bufferutil", "utf-8-validate", "supports-color"]);
const requires = new Set(
  [...source.matchAll(/\brequire\((["'`])([^"'`]+)\1\)/g)].map((m) => m[2] ?? ""),
);
const unexpected = [...requires].filter(
  (id) => !Module.isBuiltin(id) && id !== "@crowbartools/firebot-types" && !OPTIONAL.has(id),
);
assert.deepEqual(
  unexpected,
  [],
  `bundle requires modules that are not bundled: ${unexpected.join(", ")}`,
);

// 1b. Third-party license notices must be embedded in the file itself.
assert.ok(source.startsWith("/*!"), "license banner missing at the top of the bundle");
for (const needle of [
  "GNU AFFERO GENERAL PUBLIC LICENSE",
  "Additional Permissions & Exceptions",
  "Permission is hereby granted",
  "tiktok-live-connector@",
  "https://github.com/MauriceNino/firebot-tiktok",
]) {
  assert.ok(source.includes(needle), `license banner lacks: ${needle}`);
}

// 2. Load it with a stand-in for the `firebot` API that Firebot injects.
const fakeFirebot = {
  default: {
    logger: { debug() {}, info() {}, warn() {}, error() {} },
    factories: {
      variables: { createEventDataVariable: (config: unknown) => ({ definition: config }) },
      eventFilters: {
        createNumberFilter: (config: unknown) => config,
        createTextFilter: (config: unknown) => config,
      },
    },
    events: { trigger: () => Promise.resolve() },
  },
  __esModule: true,
};
const originalLoad = moduleInternals._load;
moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
  return request === "@crowbartools/firebot-types"
    ? fakeFirebot
    : originalLoad.call(this, request, ...rest);
};
const loaded = createRequire(import.meta.url)(bundlePath) as {
  default?: BuiltPlugin;
} & BuiltPlugin;
const plugin: BuiltPlugin = loaded.default ?? loaded;
moduleInternals._load = originalLoad;

// 3. Shape and minification survival (Firebot reads function names).
assert.ok(plugin, "bundle has no default export");
assert.equal(
  plugin.manifest.version,
  process.env["PLUGIN_VERSION"] ?? "0.0.0-dev",
  "manifest version must be the injected PLUGIN_VERSION",
);
assert.equal(plugin.manifest.name, "TikTok LIVE");
for (const hook of ["onLoad", "onUnload", "onParameterUpdate"]) {
  const fn = plugin[hook];
  assert.equal(typeof fn, "function", `${hook} is missing`);
  assert.equal(
    (fn as { name: string }).name,
    hook,
    `${hook} lost its name (minification mangled it)`,
  );
}
assert.ok(plugin.registers.eventSources.length > 0, "no event sources registered");

console.log(
  `OK: ${path.basename(bundlePath)} loads, v${plugin.manifest.version}, ${(source.length / 1024 / 1024).toFixed(2)} MB`,
);
