# Contributing

Thanks for helping. This plugin is a thin connector around [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector); protocol, signing and decoding problems belong upstream.

## Setup

Requirements: Node >= 22.18 (scripts are TypeScript and run directly via Node's type stripping) and pnpm (the exact version is pinned in `package.json` via `packageManager`).

```sh
pnpm install --frozen-lockfile
pnpm check        # lint, format check, typecheck, tests
pnpm build        # dist/tiktokLive.js (single file)
pnpm smoke        # loads the built bundle the way Firebot does
```

| Script                   | What it does                                                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`              | Oxlint, type-aware                                                                                                   |
| `pnpm fmt` / `fmt:check` | Oxfmt                                                                                                                |
| `pnpm typecheck`         | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`)                                    |
| `pnpm test`              | Vitest                                                                                                               |
| `pnpm build:dev`         | Build, copy into your Firebot profile's `scripts/` folder and hot-reload a running Firebot                           |
| `pnpm smoke`             | Checks the bundle: license banner present, loads, only bundled/builtin requires, function names survive minification |

First time in Firebot: run `pnpm build:dev`, then **Plugin Manager > Install** and pick `tiktokLive.js` from the `scripts` folder it printed. After that, `pnpm build:dev` hot-reloads.

## Code guidelines

- Keep the plugin definition object (`manifest`, `parametersSchema`, `registers`, `onLoad`, ...) in `src/main.ts`. Firebot reads its function names; the build minifies but keeps names and `pnpm smoke` guards this.
- Register effects, events, variables and filters through `registers`. Never register or unregister manually.
- Only `src/connection/live-adapter.ts` touches the TikTok library at runtime. Everything else works against the small `LiveConnection` interface so it is testable with fakes.
- Treat all viewer text as untrusted: sanitize on the way in, escape for HTML on the way out.
- Never log the Euler API key or put it in error messages.
- No telemetry, no extra network calls.
- **Ask before adding a dependency.** Anything new must be AGPL-3.0 compatible; the build fails on a license outside the AGPL-compatible allowlist (`scripts/notices.mts`).

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `chore:` ...). Release notes are generated from them, so a clear subject line matters. Mark breaking changes with `!` or a `BREAKING CHANGE:` footer.

## Releasing

Versions follow [SemVer](https://semver.org). The release notes (and the changelog on GitHub Releases) are generated from commit messages; there is no hand-written changelog.

1. Make sure `main` is green.
2. Tag the commit and push the tag. There is no version-bump commit: the plugin version is taken from the tag.
   ```sh
   git tag v1.2.3
   git push origin v1.2.3
   ```
   Use a suffix such as `v1.3.0-rc.1` for a pre-release.
3. The **Release** workflow validates the tag, derives the version from it (`v1.2.3` becomes `1.2.3`, injected at build time via `PLUGIN_VERSION`), runs the checks, builds, smoke-tests the bundle and publishes a GitHub Release containing `tiktokLive.js` and `LICENSE`. The notes link the exact tag and commit.
4. Install the released file in Firebot once and connect to a live stream before announcing it.

Local builds report the version `0.0.0-dev`. To try another one: `PLUGIN_VERSION=1.2.3 pnpm build`.

## Dependency updates and protocol breakage

Renovate keeps dependencies current. The `tiktok-live-connector` update gets its own PR, top priority and a `fix(deps)` commit type, and is never auto-merged. When TikTok breaks the protocol:

1. Check the upstream repo for a fixed release.
2. Bump `tiktok-live-connector` (pinned exactly), run `pnpm check` and `pnpm build`.
3. Test with a live stream (see `docs/MANUAL_TEST_PLAN.md`), then release a patch version.
