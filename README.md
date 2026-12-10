# TikTok LIVE for Firebot

Bring TikTok LIVE chat and events into [Firebot](https://firebot.app): chat messages, gifts, follows, shares, likes, viewer joins and more, as Firebot events with `$variables` you can use in any effect list.

**[Read the documentation](https://mauricenino.github.io/firebot-tiktok/)** · 💬 **[Discord](https://discord.gg/3teHFBNQ9W)**

> [!IMPORTANT]
> **This plugin is only a thin connector.** Almost all of the hard work, reverse-engineering TikTok's LIVE protocol, signing requests, decoding the messages, is done by the open-source project **[TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector)** ([docs](https://ttlc.docs.isaackogan.com)) by zerodytrash and contributors, and by **[Euler Stream](https://www.eulerstream.com)**, whose sign server the library relies on. This plugin only translates what that library delivers into Firebot events. If TikTok changes something and things break, the fix almost always has to happen upstream first. Please support those projects.

> [!WARNING]
> **Unofficial.** This project is not affiliated with, endorsed by, or connected to TikTok or ByteDance. It relies on a reverse-engineered, undocumented protocol that TikTok can change at any time without notice. Expect occasional breakage. See [Troubleshooting](https://mauricenino.github.io/firebot-tiktok/troubleshooting).

## Quick start

Requires **Firebot 5.67.0 or newer**.

1. Download **`tiktokLive.js`** from the [latest release](../../releases/latest).
2. In Firebot open **Plugin Manager**, click **Install** and select `tiktokLive.js`.
3. Enter the TikTok username in the plugin's settings.
4. Switch on the **TikTok LIVE** toggle in Firebot's Connection Panel.

Details, all events, variables and filters are in the [documentation](https://mauricenino.github.io/firebot-tiktok/).

## Licensing

**AGPL-3.0-only**, see [LICENSE](LICENSE) and the [licensing notes](https://mauricenino.github.io/firebot-tiktok/licensing).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). The documentation lives in [`docs/`](docs) (run `pnpm docs:dev` to preview it). A manual checklist for testing against a real stream is in [docs/MANUAL_TEST_PLAN.md](docs/MANUAL_TEST_PLAN.md).
