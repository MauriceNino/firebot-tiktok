# Manual test plan (live creator)

Automated tests cover mapping, gift streaks, reconnect/backoff and the bundle. Only a real stream can show that TikTok still speaks the protocol the library expects. Run this before every release, and after every `tiktok-live-connector` bump.

**You need:** Firebot >= 5.67.0, the built `tiktokLive.js` installed, and the username of a stream that is LIVE and busy. You do not have to be the streamer; any public LIVE works. A second TikTok account (phone) that can chat, like, follow and send a gift to a test stream makes the full run possible. Without one, run only the checks marked "any stream".

Open Firebot's log folder and filter for `TikTok LIVE` while testing.

## 0. Setup

Create these in Firebot's **Events** tab (source **TikTok LIVE**), each with a **Chat** effect or any visible effect:

| Event                                   | Effect text                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| Chat Message                            | `$tiktokDisplayName (@$tiktokUsername): $tiktokMessage`                                 |
| Gift                                    | `$tiktokDisplayName sent $tiktokGiftCount x $tiktokGiftName = $tiktokDiamonds diamonds` |
| Follow, Share                           | `$tiktokDisplayName followed / shared`                                                  |
| Like                                    | `$tiktokLikeCount likes (total $tiktokTotalLikeCount)`                                  |
| Viewer Count                            | `$tiktokViewerCount viewers`                                                            |
| Connected / Disconnected / Stream Ended | `$tiktokStreamerUsername` (and `$tiktokDisconnectReason`)                               |

## 1. Installation and settings (any stream)

- [ ] Plugin Manager > Install `tiktokLive.js`: it appears with the name "TikTok LIVE" and its settings (username, API key, chat feed, turned-off events, gift streak timeout).
- [ ] The API key field is masked.
- [ ] Log shows `TikTok LIVE plugin loaded.`

## 2. Connecting (any stream)

- [ ] Username set, TikTok LIVE toggled on, stream live: log shows `Connected to TikTok LIVE as @name` within a few seconds; **Connected** event fires.
- [ ] `@name` and a pasted `https://www.tiktok.com/@name/live` both work.
- [ ] The Connection Panel has an INTEGRATIONS section with a **TikTok LIVE** toggle, without having clicked Link anywhere. The toggle follows the real state (on when connected).
- [ ] Switch the toggle off: it disconnects and stays disconnected. Switch it on: it connects again.
- [ ] With "Sidebar controlled" ticked, the sidebar connect button connects and disconnects it, also at launch if connect-on-launch is enabled.
- [ ] Saving settings while disconnected does not connect; changing the username or API key while connected restarts the connection; changing only other settings (turned-off events, gift streak timeout, chat feed) does not.
- [ ] Changing the username while connected switches streams (no events from the old one).
- [ ] Clear the username and save while connected: it disconnects, logs a warning, and the toggle goes off.
- [ ] Enter an invalid username (e.g. spaces or symbols) and connect: Firebot shows a "TikTok LIVE: cannot connect" notification, and the plugin does not retry.

## 3. Offline streamer (any stream)

- [ ] Enter an account that is not live: log shows `is not live. Waiting for the stream to start.` No error spam, no reconnect loop.
- [ ] Disable/unload the plugin while waiting: the log goes quiet (no further requests).
- [ ] If you can, have the account go live: the plugin connects by itself within about a minute.

## 4. Events

- [ ] **Chat:** a message shows with the right display name, username and text. Emoji and non-Latin text survive. A message containing `<b>x</b>` appears as plain text in a Chat effect (`$tiktokMessage`), as `&lt;b&gt;x&lt;/b&gt;` via `$tiktokMessageHtml`, and escaped in the activity feed.
- [ ] **Gift, non-streakable (large gift):** one event; count 1; diamonds equal the gift's value.
- [ ] **Gift, streak:** tap a streakable gift (e.g. Rose) 5 times quickly. Exactly **one** Gift event after the streak ends, with count 5 and diamonds = 5 x value (not 1+2+3+4+5).
- [ ] **Gift Streak Update:** during the same 5-tap streak, one update per step with a growing count; none for the final update and none for a non-streakable gift.
- [ ] **Gift, abandoned:** start a streak and stop. Event arrives within about 10 s with the last count. Set **Gift streak timeout** to 3: it arrives after about 3 s.
- [ ] **Gift filters:** a "TikTok Gift Diamonds >= 100" filter on a Gift event ignores small gifts; a "TikTok Gift Name is Rose" filter only fires for Rose (try "rose" too).
- [ ] **Follow / Share:** fire once per action with the right user.
- [ ] **Like:** tap the heart; events arrive with plausible counts. (TikTok omits some on busy streams.)
- [ ] **Viewer Joined:** fires as people join.
- [ ] **Viewer Count Update:** fires when the number changes, and not repeatedly for the same number. Compare against the number shown in the TikTok app.
- [ ] **Stream Ended:** end the stream (or watch one end): the event fires, then the plugin goes back to waiting for the stream to go live.

## 4b. Newer events, variables and filters

Most of these depend on TikTok features the payload mapping could not be checked against live. Note anything that never fires or shows wrong values, together with the plugin version.

- [ ] **Viewer roles:** a chat message from a moderator / subscriber / follower of the stream shows `true` in `$tiktokIsModerator` / `$tiktokIsSubscriber` / `$tiktokIsFollower` and the matching `$tiktokRoles`. `$tiktokBadges`, `$tiktokGifterLevel` and `$tiktokFanClubLevel` look plausible against the badges shown in the TikTok app. `$tiktokProfilePictureUrl` opens the viewer's picture.
- [ ] **TikTok Viewer Role filter:** "is Moderator" on Chat Message only fires for moderators; "is not Follower" only for non-followers.
- [ ] **Gift:** `$tiktokGiftId` and `$tiktokGiftImageUrl` are set; the URL opens the gift's picture.
- [ ] **Subscribe:** subscribing fires Subscribe once with `$tiktokSubscribeMonths`, and does not fire Viewer Joined.
- [ ] **Super Fan:** becoming a Super Fan fires Super Fan.
- [ ] **Emote:** sending a sticker / subscriber emote alone fires Emote with an image URL.
- [ ] **Question:** a Q&A question fires Question with its text in `$tiktokMessage`.
- [ ] **Poll:** starting a poll fires Poll Started with `$tiktokPollTitle`; voting fires Poll Votes Update with `$tiktokPollOptions`; ending it fires Poll Ended with `$tiktokPollWinner`.
- [ ] **Message Pinned:** pinning a chat message fires Message Pinned with the author and text; unpinning fires nothing.
- [ ] **Chat Message Deleted:** deleting a viewer's message as a moderator fires it with the author and text.
- [ ] **Battle:** during a LIVE match, Battle Started fires once with `$tiktokBattleOpponents`, Battle Score Update with the streamer's and the opponent's score, Battle Ended once with `$tiktokBattleResult` matching the outcome shown in the app.
- [ ] **Goal Update:** contributing to a LIVE goal fires Goal Update with plausible progress / target.
- [ ] **Filters:** TikTok Username, Display Name, Message Text (e.g. "starts with !hi"), Like Count, Viewer Count and Fan Club / Gifter Level filters only let matching events through.
- [ ] **Connection:** `$tiktokConnected`, `$tiktokIsLive` and `$tiktokConnectionState` match the toggle and the stream. **TikTok: Connect / Disconnect** with Connect, Disconnect and Toggle switches the connection, and the Connection Panel toggle follows.
- [ ] **Turned-off events:** turn off Like: Like no longer fires, and the change applies while connected, without a reconnect.

## 5. Reconnect

- [ ] Briefly turn off your network while connected: **Disconnected** event with a reason, then reconnect attempts with growing delays in the log; after the network returns it reconnects and the **Connected** event fires.
- [ ] Restart Firebot mid-stream with "Sidebar controlled" ticked and connect-on-launch enabled: reconnects automatically. Without them it stays disconnected until the toggle is switched on.

## 6. Variables and test events (no stream needed)

- [ ] In the event editor, **Test** each event: the sample data fills the variables.
- [ ] Typing `$tiktok` in an effect on a **Twitch** event does not offer the TikTok variables, and on a TikTok event offers only the matching ones (e.g. `$tiktokGiftName` only on Gift).

## 7. Secrets and logs

- [ ] With an API key set, search the whole Firebot log for the key text: it never appears, including after forcing a failure (wrong key, no network).
- [ ] Clear the key and save: a new connection no longer sends it (a wrong key stops causing auth errors).
- [ ] Set the `SIGN_API_KEY` environment variable before starting Firebot with an empty plugin key field: the plugin ignores it.

## 8. Unload

- [ ] Disable the plugin in Plugin Manager: `plugin unloaded` in the log, no further TikTok activity, no events.
- [ ] Re-enable: the toggle is back and connects when switched on (or at launch if sidebar controlled).

## Record

Date, plugin version, Firebot version, library version, tester, result per section, and anything unexpected. If a check fails because TikTok behaves differently, open a "TikTok protocol breakage" issue.
