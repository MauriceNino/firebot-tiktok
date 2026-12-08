# Troubleshooting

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

## Reporting protocol breakage

If connecting or events stopped working, first look for a newer release of this plugin and at the [upstream issues](https://github.com/zerodytrash/TikTok-Live-Connector/issues). If nothing covers it, open a **"TikTok protocol breakage"** [issue](https://github.com/MauriceNino/firebot-tiktok/issues/new/choose) here with your plugin and Firebot version and the `TikTok LIVE` log lines. **Never post your API key.** A fix usually means updating the bundled library to a new release, which this repository's dependency bot proposes with priority.
