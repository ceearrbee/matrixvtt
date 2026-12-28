/** Showcase handouts, pages, roll tables and clocks. */
import keep from './keep.json' with { type: 'json' };

const PLAYED = Date.UTC(2026, 11, 1);

const handout = (id, title, content, rest = {}) => ({
  id, title, content, image_url: null, visible_to_players: false, given_to: null, created_at: PLAYED, ...rest,
});

const WELCOME = [
  '# The Sunken Keep',
  '',
  'This room holds one of everything. The fight at the Keep Entrance is in round 3 and it is Aria\'s turn.',
  '',
  '- Handout link: [[Notice on the gate]]',
  '- Page link: [[The Sunken Keep]]',
  '- Character: [[char:chr-aria]], creature: [[npc:npc-boss]]',
  '- Item: [[item:itm-cloak]], spell: [[spell:sp-fireball]], map: [[map:map-woods]]',
  '- Table: [[roll:tbl-rumors]]',
  '- Broken link, on purpose: [[Missing page]]',
].join('\n');

export const buildHandouts = (users, media) => [
  handout('ho-welcome', 'Welcome to the showcase', WELCOME, { visible_to_players: true }),
  handout('ho-notice', 'Notice on the gate', 'By order of the War Boss: no one enters.', { visible_to_players: true, image_url: media.handout }),
  handout('ho-aria', 'A letter for Aria', 'The guild knows where you are. Burn this.', { given_to: users.player1 }),
  handout('ho-sora', 'A page for Sora', 'The wardstone answers to a name spoken backwards.', { given_to: users.player2 }),
  handout('ho-gm', 'GM notes on the keep', 'The orcs stall for time until [[npc:npc-dragon]] returns.'),
];

// A private page shows only to its author, so each user gets one.
export const buildPages = (users) => [
  ...keep.pages.map((page) => ({ ...page, author: users.gm, updated_at: PLAYED })),
  {
    id: 'pg-private-player', kind: 'fiction', visibility: 'private', author: users.player1, updated_at: PLAYED,
    title: 'Aria\'s secret', body: 'I took the wardstone. Nobody has noticed.',
  },
];

export const { tables } = keep;

export const clocks = [
  { id: 'clock-dragon', name: 'The dragon returns', segments: 8, filled: 3, gm_only: false },
  { id: 'clock-orcs', name: 'Orc reinforcements', segments: 4, filled: 1, gm_only: true },
];
