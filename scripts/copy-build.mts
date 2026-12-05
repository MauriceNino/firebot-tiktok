// Dev helper: copies the built plugin into the active Firebot profile's
// scripts folder and asks a running Firebot to hot-reload it.
// Based on the firebot-plugin-template copy script (GPL-3.0).
import { copyFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf-8")) as {
  pluginOutputName: string;
};
const fileName = `${pkg.pluginOutputName}.js`;

function appDataFolder(): string {
  switch (process.platform) {
    case "win32":
      return process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
    case "darwin":
      return path.join(os.homedir(), "Library", "Application Support");
    case "linux":
      return process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config");
    default:
      throw new Error(`Unsupported OS: ${process.platform}`);
  }
}

const dataFolder = path.join(appDataFolder(), "Firebot", "v5");
const settings = JSON.parse(
  await readFile(path.join(dataFolder, "global-settings.json"), "utf-8"),
) as { profiles?: { loggedInProfile?: string } };
const profile = settings?.profiles?.loggedInProfile;
if (!profile) throw new Error("Unable to determine the active Firebot profile");

const dest = path.join(dataFolder, "profiles", profile, "scripts", fileName);
await copyFile(path.resolve("dist", fileName), dest);
console.log(`Copied ${fileName} to ${dest}`);

try {
  const res = await fetch("http://localhost:7472/api/v1/plugins/restart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName }),
  });
  console.log(
    res.ok
      ? `Asked Firebot to reload ${fileName}.`
      : `Firebot answered ${res.status}; skipping hot-reload.`,
  );
} catch {
  console.warn("Could not reach Firebot (is it running?). Skipping hot-reload.");
}
