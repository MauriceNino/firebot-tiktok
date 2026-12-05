# Security Policy

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Please report security issues **privately** through GitHub: **Security > Report a vulnerability** on this repository (private security advisories). Do not open a public issue for a vulnerability.

Include what you found, how to reproduce it and the plugin and Firebot versions. Please do not include real API keys.

## Scope

In scope: how this plugin handles the Euler Stream API key (storage, logging, transmission), untrusted viewer text (injection into Firebot, the activity feed or overlays), and the integrity of the released `tiktokLive.js`.

Out of scope: vulnerabilities in TikTok, in Euler Stream, in Firebot itself, or in the upstream [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector); please report those to their owners. If you are unsure, report it here and we will route it.

## Design notes

- The plugin is read-only. It never uses TikTok session cookies or logs in.
- The only secret is the optional Euler Stream API key. It is stored in Firebot's plugin settings (a password field), only ever sent to Euler Stream, and redacted from logs and error messages.
- Environment variables such as `SIGN_API_KEY` and `SIGN_API_URL` are deliberately ignored so the sign server and key cannot be changed from outside.
- Viewer-supplied text is sanitized (control and bidi characters removed, length capped) and HTML-escaped in the activity feed. `$tiktokMessage` / `$tiktokDisplayName` carry plain text; `$tiktokMessageHtml` / `$tiktokDisplayNameHtml` carry HTML-escaped text for use in markup.
