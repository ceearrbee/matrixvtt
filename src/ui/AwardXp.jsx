/** GM row on the character sheet: level, XP so far, and a field to award more. */
import { h } from 'preact';

export function AwardXp({ ui, character }) {
  const { level = 1, xp_current = 0, xp_next_level: next } = character;
  const onSubmit = (e) => {
    e.preventDefault();
    const input = e.currentTarget.querySelector('input');
    const amount = parseInt(input.value, 10);
    if (!amount) return;
    ui.adjustXP(character.id, amount);
    input.value = '';
  };
  return h('form', { class: 'npc-control award-xp', onSubmit }, [
    h('label', { class: 'npc-control__label', for: 'award-xp-amount' },
      `Award XP (level ${level || 1}, ${xp_current || 0}${next ? ` of ${next}` : ''} XP)`),
    h('input', {
      type: 'number', id: 'award-xp-amount', class: 'form-input npc-control__select', step: 1, placeholder: '0',
    }),
    h('button', { type: 'submit', class: 'dbt dbt--sm' }, 'Award'),
  ]);
}
