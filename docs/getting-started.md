# Getting started

## Requirements

- **Firebot 5.67.0 or newer.** This uses Firebot's plugin system, which does not exist in older versions. (Firebot 5.67 ships Electron 39 / Node 22; the TikTok library needs Node 20+.)
- A TikTok account that is (or will be) LIVE. You do **not** need to be the streamer: any public LIVE stream can be read, and you do not need to log in to TikTok.

## Install

1. Open the [latest release](https://github.com/MauriceNino/firebot-tiktok/releases/latest) and download **`tiktokLive.js`**.
2. In Firebot open **Plugin Manager** (Tools menu or Settings) and click **Install**, then select `tiktokLive.js`.
3. Open the plugin's settings and fill in the [configuration](#configuration).
4. Switch on the **TikTok LIVE** toggle in Firebot's Connection Panel. Tick **Sidebar controlled** there if it should also connect at launch.

To update, install the newer `tiktokLive.js` over the old one.

## Configuration

| Setting                  | Description                                                                                                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **TikTok username**      | The account to read, without the `@`. A pasted `@name` or `tiktok.com/@name` link also works.                                                                                                                                                                             |
| **Euler Stream API key** | Optional. Raises the rate limits of the Euler Stream sign server. Leave empty to use the free community limits. Stored in Firebot's plugin settings; the plugin never writes it to the log.                                                                               |
| **Turned-off events**    | TikTok events that should not fire in Firebot, e.g. busy ones like Like or Viewer Joined that you don't use. Everything not selected fires, including events added by future plugin versions. The dashboard chat feed still shows chat even with Chat Message turned off. |
| **Gift streak timeout**  | Seconds a gift streak may stay silent before **Gift** fires anyway, if TikTok never reports the end of the streak. 1 to 120, default 10. Lower means faster alerts, but a viewer who pauses longer than this mid-streak can then trigger Gift twice.                      |

Connecting and disconnecting is done with the **TikTok LIVE** toggle in Firebot's Connection Panel (the plugin registers itself there). Tick **Sidebar controlled** on it to have the sidebar's connect button, and Firebot's connect-on-launch setting, include it. Changing the username or API key restarts a running connection; a disconnected plugin stays disconnected. The other settings apply immediately without reconnecting.

If the streamer is **not live**, the plugin waits and connects automatically once they go live. If the connection drops, it reconnects with exponential backoff (starting at a few seconds, capped at 5 minutes). The backoff only resets once a connection has stayed up for 45 seconds, and if the sign server rate-limits you, the plugin waits at least as long as the server asks.
