# TikTok LIVE for Firebot

Bring TikTok LIVE chat and events into [Firebot](https://firebot.app): chat messages, gifts, follows, shares, likes, viewer joins and more, as Firebot events with `$variables` you can use in any effect list.

> [!IMPORTANT]
> **This plugin is only a thin connector.** Almost all of the hard work, reverse-engineering TikTok's LIVE protocol, signing requests, decoding the messages, is done by the open-source project **[TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector)** ([docs](https://ttlc.docs.isaackogan.com)) by zerodytrash and contributors, and by **[Euler Stream](https://www.eulerstream.com)**, whose sign server the library relies on. This plugin only translates what that library delivers into Firebot events. If TikTok changes something and things break, the fix almost always has to happen upstream first. Please support those projects.

> [!WARNING]
> **Unofficial.** This project is not affiliated with, endorsed by, or connected to TikTok or ByteDance. It relies on a reverse-engineered, undocumented protocol that TikTok can change at any time without notice. Expect occasional breakage. See [Troubleshooting](#troubleshooting).

## Requirements

- **Firebot 5.67.0 or newer.** This uses Firebot's plugin system, which does not exist in older versions. (Firebot 5.67 ships Electron 39 / Node 22; the TikTok library needs Node 20+.)
- A TikTok account that is (or will be) LIVE. You do **not** need to be the streamer: any public LIVE stream can be read, and you do not need to log in to TikTok.

## Install

1. Open the [latest release](../../releases/latest) and download **`tiktokLive.js`**.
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

## Events

All events belong to the event source **TikTok LIVE** (`tiktok`). Add them in Firebot's **Events** tab like any other event, and use the variables below in the effects.

| Event                                                           | Fires when                                                                                                                         |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Chat Message**                                                | Someone writes in the LIVE chat.                                                                                                   |
| **Gift**                                                        | Someone sends a gift. See [gift streaks](#gift-streaks).                                                                           |
| **Follow**                                                      | Someone follows the streamer.                                                                                                      |
| **Share**                                                       | Someone shares the stream.                                                                                                         |
| **Like**                                                        | Someone likes the stream. TikTok batches likes and can omit updates on busy streams.                                               |
| **Viewer Joined**                                               | A viewer joins. This is a join notification, not an exact viewer count. Subscription announcements are not counted as joins.       |
| **Viewer Count Update**                                         | TikTok reports a changed current viewer count.                                                                                     |
| **Stream Ended**                                                | The LIVE stream ends.                                                                                                              |
| **Connected**                                                   | The plugin connected to the stream.                                                                                                |
| **Disconnected**                                                | The connection was lost (the plugin then reconnects on its own).                                                                   |
| **Subscribe**                                                   | Someone subscribes.                                                                                                                |
| **Super Fan**                                                   | Someone becomes a Super Fan.                                                                                                       |
| **Emote**                                                       | Someone sends a sticker / subscriber emote on its own in chat.                                                                     |
| **Question**                                                    | Someone asks a question with TikTok's Q&A feature.                                                                                 |
| **Poll Started** / **Poll Votes Update** / **Poll Ended**       | A poll starts, its votes change, it ends.                                                                                          |
| **Message Pinned**                                              | The streamer or a moderator pins a message.                                                                                        |
| **Chat Message Deleted**                                        | A moderator deletes a chat message, or all messages of a viewer. Only for messages received in the current session (the last 500). |
| **Battle Started** / **Battle Score Update** / **Battle Ended** | A LIVE battle (match) with other streamers starts, its score changes, it ends.                                                     |
| **Goal Update**                                                 | The progress of the stream's LIVE goal changes.                                                                                    |

In the event editor you can use **Test** to fire any of them with sample data, no live stream needed.

### Activity feed

Firebot only shows the events you select in the dashboard's activity feed, and plugins can't add their events to its default list. To see TikTok events there, go to **Settings → Dashboard → Activity Feed Events → Edit Events** and enable them, for example **Gift (TikTok LIVE)** and **Follow (TikTok LIVE)**. The first time the plugin loads and finds Gift or Follow turned off, it shows a single notification with these steps.

### Gift streaks

TikTok sends repeated updates while a viewer keeps tapping a streakable gift ("Rose x1, x2, x3 ..."). You can react in either way, or both:

- **Gift** fires **once, when the streak ends**, with the final count. Use this for "thank you" messages and anything that should happen once per gift. Non-streakable gifts fire this event immediately.
- **Gift Streak Update** fires on **every update while the streak is running**, with the running count (1, 2, 3 ...). Use this for live reactions, such as a counter. It is not fired for the closing update or for non-streakable gifts.

If TikTok never sends the closing update (dropped message, connection loss), the **Gift** event is emitted after 10 seconds of silence (adjustable with the **Gift streak timeout** setting), or when the connection drops or the stream ends, so a gift is not lost.

### Battles

Scores and results are from the point of view of the streamer the plugin is connected to, recognised by username among the battle's participants. If you read someone else's stream that is in a battle it does not take part in, `$tiktokBattleScore` is 0 and `$tiktokBattleResult` is empty. When TikTok does not send a result, it is derived from the last known scores. Each battle fires **Battle Started** and **Battle Ended** at most once; if the plugin connects mid-battle, it only sees score updates and the end.

## Variables

Variables are only offered, and only valid, for the TikTok events that carry them.

| Variable                                                                                                                              | Available on                                                       | Value                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `$tiktokUsername`                                                                                                                     | chat, gift, gift streak update, follow, share, like, viewer joined | The viewer's TikTok username (unique id).                                                                   |
| `$tiktokDisplayName`                                                                                                                  | same                                                               | The viewer's display name (nickname).                                                                       |
| `$tiktokDisplayNameHtml`                                                                                                              | same                                                               | Display name with HTML characters escaped. Use inside HTML.                                                 |
| `$tiktokUserId`                                                                                                                       | same                                                               | The viewer's numeric TikTok id, as text.                                                                    |
| `$tiktokProfilePictureUrl`                                                                                                            | same                                                               | https URL of the viewer's profile picture, or empty.                                                        |
| `$tiktokRoles`                                                                                                                        | same                                                               | The viewer's roles, comma separated: broadcaster, moderator, subscriber, fan club member, friend, follower. |
| `$tiktokBadges`                                                                                                                       | same                                                               | The viewer's TikTok badges, e.g. `Subscriber, Level 12, Fan club 5`.                                        |
| `$tiktokIsModerator`, `$tiktokIsSubscriber`, `$tiktokIsFollower`, `$tiktokIsFriend`, `$tiktokIsFanClubMember`, `$tiktokIsBroadcaster` | same                                                               | `true` / `false` for each role. See [viewer roles](#viewer-roles).                                          |
| `$tiktokFanClubLevel`                                                                                                                 | same                                                               | The viewer's fan club (team) level, 0 if not a member.                                                      |
| `$tiktokGifterLevel`                                                                                                                  | same                                                               | The viewer's TikTok gifter level, 0 if unknown.                                                             |
| `$tiktokMessage`                                                                                                                      | chat, question, message pinned, chat message deleted               | The chat message, plain text. See [security](#viewer-text-is-untrusted).                                    |
| `$tiktokMessageHtml`                                                                                                                  | chat, question, message pinned, chat message deleted               | The chat message with HTML characters escaped. Use inside HTML.                                             |
| `$tiktokGiftName`                                                                                                                     | gift, gift streak update                                           | Name of the gift.                                                                                           |
| `$tiktokMessageId`                                                                                                                    | chat, message pinned, chat message deleted                         | TikTok's id of the message.                                                                                 |
| `$tiktokSubscribeMonths`                                                                                                              | subscribe                                                          | Months subscribed (1 for a new subscription).                                                               |
| `$tiktokEmoteId`, `$tiktokEmoteImageUrl`                                                                                              | emote                                                              | The emote's id and https image URL.                                                                         |
| `$tiktokQuestionId`                                                                                                                   | question                                                           | TikTok's id of the question. The question text is `$tiktokMessage`.                                         |
| `$tiktokPollId`, `$tiktokPollTitle`                                                                                                   | poll started / votes update / ended                                | The poll and its question.                                                                                  |
| `$tiktokPollOptions`                                                                                                                  | same                                                               | Options with votes, e.g. `Yes: 12, No: 5`.                                                                  |
| `$tiktokPollTotalVotes`                                                                                                               | same                                                               | Votes over all options.                                                                                     |
| `$tiktokPollWinner`                                                                                                                   | same                                                               | The option with the most votes (`A / B` on a tie, empty without votes).                                     |
| `$tiktokBattleId`, `$tiktokBattleOpponents`                                                                                           | battle started / score update / ended                              | The battle and the other streamers' names.                                                                  |
| `$tiktokBattleScore`, `$tiktokBattleOpponentScore`                                                                                    | same                                                               | The connected streamer's score and the best opponent score.                                                 |
| `$tiktokBattleResult`                                                                                                                 | battle ended                                                       | `win`, `lose` or `draw` for the connected streamer, empty if unknown.                                       |
| `$tiktokGoalDescription`, `$tiktokGoalProgress`, `$tiktokGoalTarget`                                                                  | goal update                                                        | The goal and its progress.                                                                                  |
| `$tiktokGoalCompleted`                                                                                                                | goal update                                                        | `true` once progress reached the target.                                                                    |
| `$tiktokGoalContributor`                                                                                                              | goal update                                                        | Username of the viewer whose contribution caused the update, if known.                                      |
| `$tiktokGiftId`                                                                                                                       | gift, gift streak update                                           | The gift's numeric TikTok id, as text. Unlike the name, it does not depend on language.                     |
| `$tiktokGiftImageUrl`                                                                                                                 | gift, gift streak update                                           | https URL of the gift's picture, or empty.                                                                  |
| `$tiktokGiftCount`                                                                                                                    | gift, gift streak update                                           | How many were sent: final count on Gift, running count on Gift Streak Update.                               |
| `$tiktokDiamondsPerGift`                                                                                                              | gift, gift streak update                                           | Diamond value of one gift.                                                                                  |
| `$tiktokDiamonds`                                                                                                                     | gift, gift streak update                                           | Total diamonds: value per gift x count.                                                                     |
| `$tiktokLikeCount`                                                                                                                    | like                                                               | Likes in this update.                                                                                       |
| `$tiktokTotalLikeCount`                                                                                                               | like                                                               | The stream's total likes as reported by TikTok.                                                             |
| `$tiktokViewerCount`                                                                                                                  | viewer count update                                                | Current viewers reported by TikTok.                                                                         |
| `$tiktokStreamerUsername`                                                                                                             | connected, disconnected, stream ended                              | The username the plugin is connected to.                                                                    |
| `$tiktokDisconnectReason`                                                                                                             | disconnected                                                       | Why the connection was lost.                                                                                |

IDs are always strings. Diamonds are TikTok's gift metadata, not a guaranteed payout.

### Viewer roles

TikTok only sends reliable role data with **chat messages, gifts and emotes**. For the other viewer events (follow, share, like, viewer joined, ...) the roles are read from what the viewer's profile data carries (follow status, moderator flag, badges), which can be incomplete. There, `false` means "not known to be", not "known not to be". Whoever triggers **Follow** is always a follower.

### Connection

Also global, usable anywhere:

| Variable                 | Value                                                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `$tiktokConnected`       | `true` while the connection is switched on (connected, waiting for the stream, or reconnecting), like the Connection Panel toggle. |
| `$tiktokIsLive`          | `true` while connected to a stream that is live.                                                                                   |
| `$tiktokConnectionState` | `disconnected`, `connecting`, `waiting-for-live`, `connected`, `reconnecting` or `failed`.                                         |
| `$tiktokStreamer`        | The TikTok username configured in the plugin.                                                                                      |

The **TikTok: Connect / Disconnect** effect connects, disconnects or toggles the connection from any effect list (a hotkey, a Stream Deck button, a command, ...). It does not restart a connection that is already up or on its way.

## Event filters

On the **Gift** and **Gift Streak Update** events you can filter by:

- **TikTok Gift Diamonds**: total value, e.g. only react to gifts worth 100 diamonds or more.
- **TikTok Gift Count**: how many were sent.
- **TikTok Gift Name**: the gift's name (not case-sensitive), e.g. only "Rose".

On every event with a viewer:

- **TikTok Viewer Role**: the viewer is / is not a broadcaster, moderator, subscriber, fan club member, friend or follower.
- **TikTok Username** / **TikTok Display Name**: the viewer's username or display name (not case-sensitive).
- **TikTok Fan Club Level** / **TikTok Gifter Level**: the viewer's levels.

On other events:

- **TikTok Message Text** (chat, question, message pinned, chat message deleted): the text, e.g. starts with `!hello` (not case-sensitive).
- **TikTok Like Count** / **TikTok Total Like Count** (like): likes in the update, or the stream's total (a "greater than" filter matches every update past the value, not just the first).
- **TikTok Viewer Count** (viewer count update): the current viewer count.

## Viewer text is untrusted

Chat messages and names come from anyone on TikTok. The plugin strips control and text-direction-override characters from them, caps their length, and HTML-escapes them in Firebot's activity feed.

`$tiktokMessage` and `$tiktokDisplayName` (and other viewer-supplied text such as poll titles and options, battle opponent names and goal descriptions) are **plain text**, which is what you want for chat effects, text-to-speech and the like. They are not HTML-escaped. **Whenever the text ends up inside HTML** (an overlay, a custom HTML effect), use **`$tiktokMessageHtml`** and **`$tiktokDisplayNameHtml`** instead. Putting the plain variables into HTML lets a viewer inject markup or scripts through chat.

## Privacy: what leaves your machine

The plugin has no telemetry and makes no network calls of its own. All network traffic comes from the TikTok library, and it goes to two places:

- **TikTok**, directly from your computer, just like any client reading a public stream (your IP address is visible to TikTok).
- **[Euler Stream](https://www.eulerstream.com)** (`api.eulerstream.com`), a third-party sign server. TikTok requires signed requests, and the library obtains the signatures from Euler. Reading the library's code (v2.5.0), Euler receives: the TikTok stream you connect to (username and/or room id), request parameters it needs to sign (a generic user agent, platform, region hint), your **IP address** (as any HTTP server sees it), and your **API key** if you set one. No TikTok login or session cookies are involved. Euler's own terms and privacy policy apply to that data.

This is a description of the code, not an independent traffic audit; check Euler's policies if this matters for your use.

The plugin sets the sign server explicitly, ignores `SIGN_API_KEY` / `SIGN_API_URL` environment variables, and never logs your API key.

## Troubleshooting

Check Firebot's log (its logs folder, e.g. `~/.config/Firebot/v5/logs` on Linux) for lines containing `TikTok LIVE`.

| Symptom                                        | What it usually means                                                                                                                                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "is not live. Waiting for the stream to start" | Normal. The streamer is offline; the plugin checks periodically and connects when they go live.                                                                                                                                                   |
| "Could not check whether @name is live"        | Usually also normal: TikTok often gives no answer for an offline account. The plugin treats it as not live and keeps checking every minute. If the streamer **is** live and this persists, see [protocol breakage](#reporting-protocol-breakage). |
| "Cannot connect, not retrying"                 | The username is invalid. Firebot also shows a notification. Fix it in the plugin settings, then switch the toggle off and on.                                                                                                                     |
| Repeated "Too many connections" / rate limit   | The free Euler Stream limits are exhausted (many users, or you restarted a lot). Wait, or get an Euler API key. Reconnects already back off automatically.                                                                                        |
| Connects, but no events arrive                 | TikTok may have changed its protocol. Check for a newer plugin release, and see the upstream project's issues.                                                                                                                                    |
| Nothing works anymore after months             | Likely [protocol breakage](#reporting-protocol-breakage).                                                                                                                                                                                         |
| Like events are fewer than expected            | TikTok omits individual like updates on busy streams. This is on TikTok's side.                                                                                                                                                                   |

### Reporting protocol breakage

If connecting or events stopped working, first look for a newer release of this plugin and at the [upstream issues](https://github.com/zerodytrash/TikTok-Live-Connector/issues). If nothing covers it, open a **"TikTok protocol breakage"** [issue](../../issues/new/choose) here with your plugin and Firebot version and the `TikTok LIVE` log lines. **Never post your API key.** A fix usually means updating the bundled library to a new release, which this repository's dependency bot proposes with priority.

## Licensing

- This plugin: **AGPL-3.0-only** (see [LICENSE](LICENSE)).
- The bundled `tiktok-live-connector` and `tiktok-live-proto` are AGPL-3.0-only **with additional permissions and restrictions** (sections 18-21 of their license). In short: tools like this plugin may use the library; the exception is void for commercial/closed-source/hosted network services (e.g. a relay or scraping SaaS). This plugin runs locally for each streamer and is itself AGPL. Read the full terms in the comment at the top of `tiktokLive.js` or in the upstream package.
- The licenses of **all bundled dependencies** are embedded in a comment at the top of `tiktokLive.js` itself, so they travel with the file.
- **Source:** every release is built from the matching git tag, and each release page links the exact tag and commit.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). A manual checklist for testing against a real stream is in [docs/MANUAL_TEST_PLAN.md](docs/MANUAL_TEST_PLAN.md).
