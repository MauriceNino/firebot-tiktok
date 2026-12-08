# Security and privacy

## Viewer text is untrusted

Chat messages and names come from anyone on TikTok. The plugin strips control and text-direction-override characters from them, caps their length, and HTML-escapes them in Firebot's activity feed.

`$tiktokMessage` and `$tiktokDisplayName` (and other viewer-supplied text such as poll titles and options, battle opponent names and goal descriptions) are **plain text**, which is what you want for chat effects, text-to-speech and the like. They are not HTML-escaped. **Whenever the text ends up inside HTML** (an overlay, a custom HTML effect), use **`$tiktokMessageHtml`** and **`$tiktokDisplayNameHtml`** instead. Putting the plain variables into HTML lets a viewer inject markup or scripts through chat.

## Privacy: what leaves your machine

The plugin has no telemetry and makes no network calls of its own. All network traffic comes from the TikTok library, and it goes to two places:

- **TikTok**, directly from your computer, just like any client reading a public stream (your IP address is visible to TikTok).
- **[Euler Stream](https://www.eulerstream.com)** (`api.eulerstream.com`), a third-party sign server. TikTok requires signed requests, and the library obtains the signatures from Euler. Reading the library's code (v2.5.0), Euler receives: the TikTok stream you connect to (username and/or room id), request parameters it needs to sign (a generic user agent, platform, region hint), your **IP address** (as any HTTP server sees it), and your **API key** if you set one. No TikTok login or session cookies are involved. Euler's own terms and privacy policy apply to that data.

This is a description of the code, not an independent traffic audit; check Euler's policies if this matters for your use.

The plugin sets the sign server explicitly, ignores `SIGN_API_KEY` / `SIGN_API_URL` environment variables, and never logs your API key.
