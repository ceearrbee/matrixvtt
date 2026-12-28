/** Showcase guides: one the GM moves for everyone, one each user runs alone. */

const beat = (id, title, text, rest = {}) => ({ id, title, text, unlocks: [], checks: [], choices: [], ...rest });

export const guides = [
  {
    id: 'guide-siege', name: 'Into the keep', pace: 'gm', disclosure: false,
    beats: [
      beat('gate', 'The gate', 'The gate stands open. Someone wants you inside.', {
        gm_text: 'Two orcs watch from the hall.', unlocks: ['dice', 'sheet', 'chat'],
        checks: [{
          label: 'Spot the watchers', field: 'attributes.wis', modifiers: [{ label: 'dusk', value: -2 }],
          math: 'Roll against Wisdom, minus 2 for the poor light.',
          bands: [
            { min_margin: 5, text: 'You count both orcs before they see you.', effects: [] },
            { min_margin: 0, text: 'One shape moves in the hall.', effects: [{ clock_id: 'clock-orcs', delta: 1 }] },
            { text: 'A horn sounds. You were seen.', effects: [{ clock_id: 'clock-orcs', delta: 2 }, { field: 'hp_current', delta: -1 }] },
          ],
        }],
      }),
      beat('hall', 'The hall', 'The War Boss rises from a stolen throne.', {
        unlocks: ['combat', 'maps'],
        choices: [
          { label: 'Fight', feedback: 'Steel rings out.' },
          { label: 'Go back to the gate', feedback: 'You step back into the dusk.', goto_beat_id: 'gate' },
        ],
      }),
      beat('cellar', 'The cellar door', 'Cold air rises from the stairs.', { unlocks: ['handouts'] }),
    ],
  },
  {
    id: 'guide-shrine', name: 'The old shrine', pace: 'self', disclosure: true,
    beats: [
      beat('arrive', 'At the shrine', 'Moss covers a stone face. Its mouth is open.', {
        unlocks: ['dice', 'sheet', 'combat', 'maps', 'handouts', 'chat'],
        checks: [{
          label: 'Reach inside', target: 12, modifiers: [],
          bands: [
            { min_margin: 0, text: 'Your fingers close on a coin.', effects: [] },
            { text: 'Something bites.', effects: [{ field: 'hp_current', delta: -2 }] },
          ],
        }],
        choices: [{ label: 'Leave an offering', feedback: 'The stone face smiles.', goto_beat_id: 'leave' }],
      }),
      beat('leave', 'Leaving', 'The path back seems shorter.'),
    ],
  },
];

// Both stopped, so no area is locked when the room opens. The siege guide resumes at its second beat.
export const guideProgress = [
  { id: 'guide-siege', beat_id: 'hall', done: ['gate'], active: false },
];
