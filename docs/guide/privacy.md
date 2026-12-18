# Privacy

## What MatrixVTT stores and where

MatrixVTT is a web page and nothing more. It has no server, no accounts of its own and no database. Everything it
keeps is in one of two places.

### On your homeserver

Your homeserver is the Matrix server you signed in to (or the one your Matrix app uses, if you run MatrixVTT as a
widget). Each campaign is a Matrix room on it. The room holds:

- the campaign itself: maps, tokens, fog, characters, NPCs, handouts, notes and settings;
- chat, dice rolls and the game log;
- any pictures you upload, such as map images and portraits.

Whoever runs the homeserver can see what is stored there, just as they can for any other Matrix room. Choose a
homeserver you trust.

### In this browser

Your browser keeps a few things so you don't have to set them up every visit:

- your sign-in, so you stay logged in (standalone page only);
- display preferences: theme, layout, accessibility settings, which panels are open, turn notifications;
- saved dice rolls and unsent chat drafts;
- a cached copy of the room so it opens quickly, plus a backup snapshot of the campaign;
- a short queue of changes waiting to be sent if your connection drops.

None of this leaves your browser. Signing out removes your sign-in, the cached room and any unsent changes.
**Clear this browser**, under **Trouble signing in?** in the sidebar, clears everything else too.

## What it does not do

- **No analytics and no tracking.** MatrixVTT does not count visits, record clicks or report errors anywhere.
- **No third-party requests.** Fonts, icons and map backgrounds ship with the app. Links to outside sites, such as
  the ambientCG credit, open only when you click them.

The one exception is content your group adds. If someone uses a picture by web address instead of uploading it,
your browser loads that picture from the site it points to, and that site can see your IP address.

## Who can read your campaign

Everyone in the campaign room receives the whole campaign, including what the GM has hidden. MatrixVTT hides
those parts from players on screen, but **hidden is not secret**: any player can read them with another Matrix
app or a browser's developer tools.

The same goes for asides (`/w`). MatrixVTT shows an aside only to the people it is for, but other Matrix apps show it
to everyone in the room.

Dice rolls have two GM-only settings under "Who sees your rolls". **GM only** posts the roll in the campaign room
with a flag, so other players' Matrix apps can still read it. **GM only, private room** sends it to a separate room
that holds only you and the GMs, so other players never receive it. The first such roll creates that room and
invites the GMs; their MatrixVTT joins it for them. The private room needs the standalone page, because a widget
cannot create rooms.

If something must stay private, keep it out of the campaign room: send it as a direct message, or use a separate
room for the GM.

MatrixVTT refuses to open encrypted rooms. It cannot encrypt campaign data, and it would rather say so than look
safer than it is.

For the technical version, see [Security Notes](../SECURITY-NOTES.md).
