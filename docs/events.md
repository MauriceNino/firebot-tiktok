# Events

All events belong to the event source **TikTok LIVE** (`tiktok`). Add them in Firebot's **Events** tab like any other event, and use the [variables](./variables) in the effects.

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

## Activity feed

Firebot only shows the events you select in the dashboard's activity feed, and plugins can't add their events to its default list. To see TikTok events there, go to **Settings → Dashboard → Activity Feed Events → Edit Events** and enable them, for example **Gift (TikTok LIVE)** and **Follow (TikTok LIVE)**. The first time the plugin loads and finds Gift or Follow turned off, it shows a single notification with these steps.

## Gift streaks

TikTok sends repeated updates while a viewer keeps tapping a streakable gift ("Rose x1, x2, x3 ..."). You can react in either way, or both:

- **Gift** fires **once, when the streak ends**, with the final count. Use this for "thank you" messages and anything that should happen once per gift. Non-streakable gifts fire this event immediately.
- **Gift Streak Update** fires on **every update while the streak is running**, with the running count (1, 2, 3 ...). Use this for live reactions, such as a counter. It is not fired for the closing update or for non-streakable gifts.

If TikTok never sends the closing update (dropped message, connection loss), the **Gift** event is emitted after 10 seconds of silence (adjustable with the **Gift streak timeout** [setting](./getting-started#configuration)), or when the connection drops or the stream ends, so a gift is not lost.

## Battles

Scores and results are from the point of view of the streamer the plugin is connected to, recognised by username among the battle's participants. If you read someone else's stream that is in a battle it does not take part in, `$tiktokBattleScore` is 0 and `$tiktokBattleResult` is empty. When TikTok does not send a result, it is derived from the last known scores. Each battle fires **Battle Started** and **Battle Ended** at most once; if the plugin connects mid-battle, it only sees score updates and the end.
