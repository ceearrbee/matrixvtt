/**
 * DOM helpers for the entity form. Preact modal lives in
 * EntityForm.jsx; this module keeps the pure helpers entity/forms.js uses.
 */

export function collectNPCExtendedFields(modal) {
  const fields = {};
  const text = (key, id) => {
    const input = modal.querySelector(`#${id}`);
    if (input) fields[key] = input.value.trim();
  };
  text('senses', 'npc-senses');
  text('languages', 'npc-languages');
  text('alignment', 'npc-alignment');
  text('creature_type', 'npc-creature-type');
  text('multiattack', 'npc-multiattack');
  text('damage_resistances', 'npc-damage-resistances');
  text('damage_immunities', 'npc-damage-immunities');
  text('condition_immunities', 'npc-condition-immunities');
  const legendary = modal.querySelector('#npc-legendary-count');
  if (legendary) fields.legendary_actions_count = parseInt(legendary.value, 10) || 0;
  return fields;
}
