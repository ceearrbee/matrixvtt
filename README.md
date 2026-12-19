THIS IS A WORK IN PROGRESS, THERE WILL BE MAJOR DESIGN, IMPLEMENTATION CHANGES AS IT IS AN EXPERIMENT!!!!

I MADE A ROOM!! #matrixvtt:mozilla.org !!!!

# MatrixVTT

MatrixVTT is a virtual tabletop for running tabletop roleplaying games in a web browser. You get a shared map with
tokens and fog of war, character sheets, dice, initiative and chat. It works with D&D 5e, Fate, Old-School
Essentials, PbtA, GURPS and several other systems, or with a ruleset file you write yourself.

There is nothing to install and no MatrixVTT account. Your game is stored in a room on
[Matrix](https://matrix.org), the open chat network, using the Matrix account you already have or make for free.

**Open the app:** [ceearrbee.github.io/matrixvtt/app.html](https://ceearrbee.github.io/matrixvtt/app.html)

## AI Notice

Hi everyone! Part of my professional life is understanding AI and how it works, and as such I have to experiment
with it and apply it so I can reflect and inform on it. This tool is one that has been aided by AI as a way for 
me to accomplish that. 

However, the main design principles, experimentation and thought of usability, accessibility and use were all done
by me and all AI implementation was with a fair amount of oversight on my part - no "vibe coding", etc. 

## Running a game

1. Open the app and sign in with your Matrix account. If you don't have one, the sign-in page links to a free one.
2. Start a new campaign: name it and pick the game system. You made it, so you are the GM.
3. Open Invite players, copy the link and send it to your group.
4. Players open the link, sign in and pick a character.

The [GM quickstart](https://ceearrbee.github.io/matrixvtt/docs/guide/gm-quickstart) walks through each step,
including maps, fog and combat.

If your group already uses Element, you can add MatrixVTT to a room as a widget. Type this in the room's message
box, and Element fills in the two `$` values:

```text
/addwidget https://ceearrbee.github.io/matrixvtt/?matrix_user_id=$matrix_user_id&matrix_room_id=$matrix_room_id
```

The [setup guide](https://ceearrbee.github.io/matrixvtt/docs/SETUP) has the steps and what to check if it does not load.

## Who can see what

MatrixVTT has no server of its own. The campaign is kept in the Matrix room, on the same homeservers that carry
any other Matrix chat. Your browser keeps your sign-in and preferences. There are no analytics.

Everyone in the room receives the whole campaign. The app keeps hidden NPCs, invisible tokens, private pages and
unrevealed handouts off players' screens, but a player can still read them with another Matrix app. Hidden means
out of sight, not private. Asides to one player work the same way. For something that must stay private, use a direct message.

Encrypted rooms are not supported. The [privacy page](https://ceearrbee.github.io/matrixvtt/docs/guide/privacy)
has the details.

## Help and bug reports

- Questions and bugs: [open an issue](https://github.com/ceearrbee/matrixvtt/issues). Say what you did, what you
  expected, and which browser you used.
- Security problems: please report them privately. See [SECURITY.md](SECURITY.md).

## For developers

MatrixVTT is plain JavaScript with Preact for the interface, Konva for the map and Yjs for live sync. It builds to
static files with Vite and is hosted on GitHub Pages. The same code runs as a standalone page (`app.html`) and as a
Matrix widget (`index.html`).

You need Node.js 22.

```bash
npm install
npm run dev        # http://localhost:5173/app.html
npm test
npm run check:ci   # everything CI checks
npm run build      # static site in dist/
```

`npm install` sets up git hooks. Before each commit they run lint, the type check and a scan for unsafe
patterns; before each push they run the tests.

More reading:

- [Local setup](docs/SETUP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Matrix integration](docs/MATRIX-INTEGRATION.md)
- [Ruleset format](docs/RULESET-SPEC.md)
- [Security notes](docs/SECURITY-NOTES.md)
- [Roadmap](docs/ROADMAP.md)

## License

MatrixVTT is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0-only). See [LICENSE](LICENSE).
Bundled game content and art carry their own licenses, listed in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
