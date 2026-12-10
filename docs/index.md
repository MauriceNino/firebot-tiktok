# TikTok LIVE for Firebot

Bring TikTok LIVE chat and events into [Firebot](https://firebot.app): chat messages, gifts, follows, shares, likes, viewer joins and more, as Firebot events with `$variables` you can use in any effect list.

> [!IMPORTANT]
> **This plugin is only a thin connector.** Almost all of the hard work, reverse-engineering TikTok's LIVE protocol, signing requests, decoding the messages, is done by the open-source project **[TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector)** ([docs](https://ttlc.docs.isaackogan.com)) by zerodytrash and contributors, and by **[Euler Stream](https://www.eulerstream.com)**, whose sign server the library relies on. This plugin only translates what that library delivers into Firebot events. If TikTok changes something and things break, the fix almost always has to happen upstream first. Please support those projects.

> [!WARNING]
> **Unofficial.** This project is not affiliated with, endorsed by, or connected to TikTok or ByteDance. It relies on a reverse-engineered, undocumented protocol that TikTok can change at any time without notice. Expect occasional breakage. See [Troubleshooting](./troubleshooting).

Questions, ideas or want to chat? Join the [Discord](https://discord.gg/3teHFBNQ9W).

## Where to go next

- [Getting started](./getting-started): requirements, installation and configuration.
- [Events](./events): every event the plugin fires, plus activity feed, gift streaks and battles.
- [Variables](./variables): all `$tiktok…` variables and which events carry them.
- [Event filters](./filters): restrict events by gift, viewer, role, text and more.
- [Security and privacy](./security-privacy): untrusted viewer text and what leaves your machine.
- [Troubleshooting](./troubleshooting): log lines, common symptoms and reporting breakage.
- [Licensing](./licensing)
