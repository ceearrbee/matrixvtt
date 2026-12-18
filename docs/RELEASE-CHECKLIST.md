# Release checklist

Work through this list before each release. You need Node.js 22, a clean working tree, and a test account on a
Matrix homeserver you can use for a live run.

## 1. Bump the version

Raise `version` in `package.json`. The deploy refuses to ship an unchanged version, because the service worker
would never notice the new build.

## 2. Run the checks

```sh
npm ci
npm run check:ci
```

`check:ci` runs the same list of checks as CI's `check` job and the deploy job, so a green run here means CI
should be green too.

Then look at the dependency audit:

```sh
npm audit --omit=dev
npm audit
```

The first must be clean. Anything new in the second goes into the accepted list in `docs/SECURITY-NOTES.md`, or
gets fixed.

## 3. Build and smoke test

```sh
npm run build
npm run test:smoke
```

The smoke tests read `dist/`. They check that asset paths carry the `/matrixvtt/` base, that the pages ship a
Content Security Policy without `'unsafe-inline'` scripts, that `health.json` is there, and that the build names no
unexpected outside sites and no remote logger.

## 4. Run the browser tests

```sh
npm run test:e2e
```

These run in Chromium, Firefox, WebKit and an iPhone SE profile. CI runs them too, but a local run catches
problems without spending CI minutes.

## 5. Play a short session

Sign in on two browsers, one as GM and one as a player, and check by hand:

- Creating a blank campaign gives a default map and settings, with no errors in the console.
- Setting up a campaign in a room that already has one asks you to type a confirmation first.
- The first-run tour runs from start to finish.
- Moving a token, revealing fog and rolling dice show up on the other browser.
- Turning the network off shows the sync warning, and turning it back on recovers without losing changes.
- A burst of edits that hits the homeserver's rate limit is queued and sent, not dropped.
- Deleting a map or campaign shows progress and ends in a consistent state.

## 6. Check accessibility by hand

- Every control can be reached and used with the keyboard.
- The focus ring is visible everywhere.
- Text keeps WCAG AA contrast in all four themes.
- Dialogs keep focus inside while open and return it to where it was when closed.
- Status changes are announced to screen readers.

## 7. Publish

```sh
scripts/publish-clean.sh -m "What this release changes"
```

This stages the release on the `clean-main` branch for the public repository and prints the push command. Push it
yourself. CI then runs `check` and `lighthouse`, and the deploy to GitHub Pages starts only when both pass. The
browser matrix runs only on demand: Actions > E2E > Run workflow.

## 8. Check the live site

- `health.json` on the live site shows the new version. The deploy job checks this, but look anyway.
- `app.html` loads with no console errors, and its `build-version` meta tag matches.
- Sign in and open a campaign.

## 9. Write the release notes

Say what changed for players and GMs in plain words. Mention any known problems, and any change to what the app
stores or who can see it.
