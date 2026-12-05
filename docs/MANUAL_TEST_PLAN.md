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

- [ ] Plugin Manager > Install `tiktokLive.js`: it appears with the name "TikTok LIVE" and the three settings (username, connect switch, API key).
- [ ] The API key field is masked.
- [ ] Log shows `TikTok LIVE plugin loaded.`

## 2. Connecting (any stream)

- [ ] Username set, auto-connect on, stream live: log shows `Connected to TikTok LIVE as @name` within a few seconds; **Connected** event fires.
- [ ] `@name` and a pasted `https://www.tiktok.com/@name/live` both work.
- [ ] Switch "Connect to TikTok LIVE" off: it disconnects and stays disconnected, also after restarting Firebot. Switch it on: it connects again.
- [ ] Changing the username while connected switches streams (no events from the old one).
- [ ] Clear the username and save: it disconnects and logs a warning only on a manual connect.

## 3. Offline streamer (any stream)

- [ ] Enter an account that is not live: log shows `is not live. Waiting for the stream to start.` No error spam, no reconnect loop.
- [ ] Disable/unload the plugin while waiting: the log goes quiet (no further requests).
- [ ] If you can, have the account go live: the plugin connects by itself within about a minute.

## 4. Events

- [ ] **Chat:** a message shows with the right display name, username and text. Emoji and non-Latin text survive. A message containing `<b>x</b>` appears as plain text in a Chat effect (`$tiktokMessage`), as `&lt;b&gt;x&lt;/b&gt;` via `$tiktokMessageHtml`, and escaped in the activity feed.
- [ ] **Gift, non-streakable (large gift):** one event; count 1; diamonds equal the gift's value.
- [ ] **Gift, streak:** tap a streakable gift (e.g. Rose) 5 times quickly. Exactly **one** Gift event after the streak ends, with count 5 and diamonds = 5 x value (not 1+2+3+4+5).
- [ ] **Gift Streak Update:** during the same 5-tap streak, one update per step with a growing count; none for the final update and none for a non-streakable gift.
- [ ] **Gift, abandoned:** start a streak and stop. Event arrives within about 10 s with the last count.
- [ ] **Gift filters:** a "TikTok Gift Diamonds >= 100" filter on a Gift event ignores small gifts; a "TikTok Gift Name is Rose" filter only fires for Rose (try "rose" too).
- [ ] **Follow / Share:** fire once per action with the right user.
- [ ] **Like:** tap the heart; events arrive with plausible counts. (TikTok omits some on busy streams.)
- [ ] **Viewer Joined:** fires as people join.
- [ ] **Viewer Count Update:** fires when the number changes, and not repeatedly for the same number. Compare against the number shown in the TikTok app.
- [ ] **Stream Ended:** end the stream (or watch one end): the event fires, then the plugin goes back to waiting for the stream to go live.

## 5. Reconnect

- [ ] Briefly turn off your network while connected: **Disconnected** event with a reason, then reconnect attempts with growing delays in the log; after the network returns it reconnects and the **Connected** event fires.
- [ ] Restart Firebot mid-stream: reconnects automatically.

## 6. Variables and test events (no stream needed)

- [ ] In the event editor, **Test** each event: the sample data fills the variables.
- [ ] Typing `$tiktok` in an effect on a **Twitch** event does not offer the TikTok variables, and on a TikTok event offers only the matching ones (e.g. `$tiktokGiftName` only on Gift).

## 7. Secrets and logs

- [ ] With an API key set, search the whole Firebot log for the key text: it never appears, including after forcing a failure (wrong key, no network).
- [ ] Clear the key and save: a new connection no longer sends it (a wrong key stops causing auth errors).
- [ ] Set the `SIGN_API_KEY` environment variable before starting Firebot with an empty plugin key field: the plugin ignores it.

## 8. Unload

- [ ] Disable the plugin in Plugin Manager: `plugin unloaded` in the log, no further TikTok activity, no events.
- [ ] Re-enable: connects again.

## Record

Date, plugin version, Firebot version, library version, tester, result per section, and anything unexpected. If a check fails because TikTok behaves differently, open a "TikTok protocol breakage" issue.
