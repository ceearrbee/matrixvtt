/** Showcase characters, NPCs, items and spells: the Sunken Keep cast plus one spell for each higher level. */
import keep from './keep.json' with { type: 'json' };

const spell = (id, name, level, school, rest) => ({
  id, name, level, school, casting_time: '1 action', range: '60 feet', duration: 'Instantaneous', components: 'V, S',
  concentration: false, ritual: false, prepared: false, description: `Showcase spell of level ${level}.`, ...rest,
});

const HIGHER_SPELLS = [
  spell('sp-ice-storm', 'Ice Storm', 4, 'Evocation', { damage: '2d8+4d6', damage_type: 'cold', save_ability: 'dex' }),
  spell('sp-wall-of-force', 'Wall of Force', 5, 'Evocation', { concentration: true, duration: 'Concentration, up to 10 minutes' }),
  spell('sp-true-seeing', 'True Seeing', 6, 'Divination', { range: 'Touch', duration: '1 hour' }),
  spell('sp-teleport', 'Teleport', 7, 'Conjuration', { range: '10 feet', components: 'V' }),
  spell('sp-clone', 'Clone', 8, 'Necromancy', { casting_time: '1 hour', range: 'Touch' }),
  spell('sp-foresight', 'Foresight', 9, 'Divination', { casting_time: '1 minute', duration: '8 hours', ritual: true }),
];

export const items = keep.items;
export const spells = [...keep.spells, ...HIGHER_SPELLS];

// Kael and Finn stay unclaimed, so a player can still claim one.
export function buildCharacters(users) {
  const owners = { 'chr-aria': users.player1, 'chr-sora': users.player2 };
  return keep.characters.map((character) => ({
    ...character,
    player_user_id: owners[character.id] ?? null,
    ...(character.id === 'chr-sora' ? { spell_ids: [...character.spell_ids, ...HIGHER_SPELLS.map((s) => s.id)] } : {}),
  }));
}

export const npcs = keep.npcs;
