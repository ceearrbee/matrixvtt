# Security policy

## Reporting a problem

Please report security problems privately, not in a public issue.

Open a private report at
[github.com/ceearrbee/matrixvtt/security/advisories/new](https://github.com/ceearrbee/matrixvtt/security/advisories/new).
Only the maintainers can see it. Include what you found, how to reproduce it, and which version you saw it in
(the site's `health.json` shows it).

You should hear back within a week. Once a fix ships, the advisory is published and you are credited unless you
ask not to be.

Only the latest release is supported. Fixes go into the next release rather than being backported.

## In scope

- The MatrixVTT web app, in both the standalone page (`app.html`) and the widget (`index.html`).
- Anything that lets content from another user run script in your browser, read your login, or act as you.
- Anything that lets a player change something the homeserver should have stopped, such as room settings that
  need GM power level.
- The published site's files, including its Content Security Policy.

## Out of scope

- Players at your table reading GM-hidden content. Everything in the campaign room is sent to every member, so
  hidden is not secret. This is a known limit, described below.
- A player with a modified client editing tokens, sheets or fog. The campaign data is shared, and the homeserver
  does not check who wrote each change.
- Problems in your Matrix homeserver or in other Matrix apps. Report those to their own projects.
- Advisories in development tools that never ship to users. `docs/SECURITY-NOTES.md` lists the ones we know about.

## How MatrixVTT handles trust

MatrixVTT is a set of static files in your browser. It has no server of its own. Your campaign lives in a Matrix
room on the homeserver you sign in to, and the homeserver is the only thing that can enforce rules.

- **Who is GM** comes from the room's power levels, which the homeserver enforces.
- **Campaign contents** (tokens, sheets, maps, fog, handouts) are shared with everyone in the room. The app hides
  some of it from players, but any member can read all of it with another Matrix app.
- **Asides** (`/w`) are visible to every room member in other Matrix apps.
- **Encrypted rooms** are refused, because the app cannot encrypt campaign data and will not pretend to.
- **Scripts in the page** are limited by a Content Security Policy, and everything other users write is escaped or
  sanitized before it is shown.

The full details are in [docs/SECURITY-NOTES.md](docs/SECURITY-NOTES.md).
