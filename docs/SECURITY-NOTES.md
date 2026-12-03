# Security Notes

To report a vulnerability, see [SECURITY.md](https://github.com/ceearrbee/matrixvtt/security/policy).

## Trust model

MatrixVTT is a set of static files. It has no server of its own, so the Matrix homeserver is the only thing that can enforce anything.

- **Enforced by the homeserver (power levels).** GM authority: `isGM()` reads the user's `m.room.power_levels` entry (50 or more), never `settings.gm_user_ids`. The roster in settings is for display and promotion only; forging it in the shared document grants nothing. State events (Yjs snapshots, settings stubs) need power level 50 through `state_default`.
- **Not enforced: the Yjs data plane.** Entity state (tokens, HP, fog, characters, maps) syncs as `com.matrixvtt.yjs.update` timeline events, which any joined member can send. A modified client can rewrite any entity and honest clients will merge it. Client-side checks (`canEditEntity`, `canMoveToken`) are UX guards, not security boundaries. In an invite-only room the attacker is a player at your own table, so the worst case is cheating, not account or data compromise. A public room extends that to anyone who joins. Filtering updates by sender would mean replaying each one against a scratch document; it is not built.
- **Not enforced: confidentiality of anything in the room.** Every joined client receives the whole Yjs document, so GM-hidden NPCs, invisible tokens, "Only me" pages and unrevealed handouts are on every player's machine. The filter that hides them runs on the way to the signals (`stateManager-yjs-bridges.js`), so it is presentational. **GM-hidden content is hidden, not secret:** any member can read all of it with Element's developer tools or any other Matrix app, with no modified client needed. Asides (`/w`) are ordinary `m.room.message` events with a `whisper_to` field, so other clients show them to every member. The app warns about this in setup, in the composer and in the room. Real privacy needs a separate room (a direct message, or a GM-only room). Dice rolls can use one: "GM only, private room" (standalone only, `src/client/gm-room.js`) sends the roll to an unencrypted invite-only room holding the roller and the GMs, linked to the campaign by `com.matrixvtt.gm_room_for` in its `m.room.create` content. A GM's client auto-joins invites carrying that link for the open campaign, so any member can put a room in front of the GM this way; it only reaches the GM's log, as a campaign-room message would.
- **Encrypted rooms are refused.** The standalone client ships no end-to-end encryption, and campaign snapshots are state events, which Matrix never encrypts. Rather than appear to protect data it does not, MatrixVTT refuses to open a room with `m.room.encryption` in both modes (`src/utils/room-access.js`).
- **The app acts on no one else's messages.** Chat text from other clients is displayed, never executed: a `!roll` typed in Element is left for whatever dice bot the room runs.

## XSS defenses

There are two layers, and either one alone should stop a script injection.

- **Escaping and sanitizing.** Every network-authored string passes through `esc()` or `renderMarkdown` (escape, then marked, then DOMPurify). The `vtt/no-raw-html-interpolation` lint rule and `scripts/scan-bad-patterns.sh` catch raw interpolation into HTML. Tests: `renderMarkdown.test.js`, `*Escaping.test.js`, `uiSecurity.test.js`.
- **Content Security Policy.** `index.html` and `app.html` carry a CSP meta tag. At build time `vite.csp.js` hashes every inline `<script>` and inline event handler and writes those hashes into `script-src`, removing `'unsafe-inline'`. An injected script that is not byte-for-byte one of the shipped ones does not run. `src/__tests__/viteCspHashes.test.js` covers the plugin, `tests/smoke/static-build.test.js` checks the built pages, and `tests/e2e/csp.spec.js` checks that the app still boots under the policy.

What the policy still allows, and why:

- `style-src 'unsafe-inline'`: Preact and Konva set inline styles. Styles cannot run script.
- `'wasm-unsafe-eval'`: allows compiling WebAssembly only. It does not allow `eval` of JavaScript.
- `connect-src https: wss:` and `img-src https:`: the user picks their homeserver at login, so its origin is unknown at build time. Map and handout images can also be plain web addresses, which load from wherever they point.

## DOMPurify

DOMPurify is pinned at **3.4.17**, both as a direct dependency and, through `overrides`, inside `@toast-ui/editor`. Releases 3.4.8 through 3.4.13 stripped the first node of the input and passed the rest through, `<script>` and `onerror` included, so the canary in `src/__tests__/renderMarkdown.test.js` ("strips event handlers and scripts") must pass before any upgrade lands. Dependabot proposes DOMPurify updates like any other package; the canary is the gate.

That test file runs under jsdom, not happy-dom. DOMPurify reads `nodeName` through the `Node.prototype` getter, which happy-dom overrides per subclass, so under happy-dom the canary can fail against a DOMPurify release that works in real browsers. jsdom behaves like the browsers here.

## Accepted advisories

`npm audit --omit=dev` reports nothing. Everything below is in development tooling only and never reaches the files users load.

`npm audit` without `--omit=dev` reports advisories, all in build, test, docs and CI tooling:

- **Dev server and test runner:** `vite` 8.0.16 (path traversal in the dev server's optimized deps), `@vitest/mocker`, `happy-dom`, `launch-editor`. These run only on a developer machine against our own source. Fix by raising the lockfile versions.
- **Docs site:** `vitepress` 1.6.4 bundles `vite` 5.4, `vue` and `@vue/server-renderer`. The docs are built from our own Markdown, so the vulnerable inputs are not attacker-controlled. Upgrade when VitePress 2 is stable.
- **Lighthouse CI:** `@lhci/cli` pulls in `express`, `proxy-addr`, `body-parser`, `compression`, `puppeteer-core`, `lighthouse`, `extract-zip`, `basic-ftp`, `proxy-agent`, `pac-proxy-agent`, `get-uri`, `tmp` and others. It runs non-interactively on throwaway CI runners against our own build.
- **Bundle-size gate:** `@size-limit/preset-app` pulls in `@size-limit/time`, `estimo`, `find-chrome-bin`, `@puppeteer/browsers` and `chromium-bidi` to time our own build in a headless browser.
- **Mutation testing:** `@stryker-mutator/core` and `@stryker-mutator/vitest-runner` inherit the `minimatch` advisory. `npm run test:mutation` runs them only on a developer machine against our own source.
- **Build helpers:** `sharp` (background thumbnails), `browserslist`, `brace-expansion`, `minimatch`, `js-yaml`, `nanoid`, `source-map-js`, `uuid`, `zod`, `smol-toml`, `ip-address`, `baseline-browser-mapping`. These process only files from this repository.

Most of these clear with a lockfile refresh. Do one per release and update this list.

## Resolved

- **DOMPurify advisories up to 3.4.12:** fixed 2026-11-03 by moving to 3.4.17 once the canary passed against it.
- **joi RangeError (GHSA-q7cg-457f-vx79):** fixed 2026-07-01 through `overrides` (transitive through `@matrix-widget-toolkit/api`).
- **joi `isoDate()` ReDoS (GHSA-6h2x-m376-mqjq, high) and prototype advisories:** fixed 2026-10-18, override raised again on 2026-11-03 to `^17.13.9`.
- **qs:** override set to `^6.17.1` on 2026-11-03.
- **prosemirror-view paste XSS (GHSA-c8x8-7fp4-3x9w, high):** fixed 2026-10-18 by moving the lockfile to `1.42.6`, inside `@toast-ui/editor`'s `^1.18.7` range.

## Audit verification

CI gates on:

```sh
npm audit --omit=dev --audit-level=high
```

Expected: clean. Plain `npm audit --omit=dev` should also be clean. Anything high or critical in production dependencies needs triage the same day.
