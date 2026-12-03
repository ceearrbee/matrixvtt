/**
 * DynamicAttributes - Preact replacement for `renderDynamicAttributes`.
 * Renders the active ruleset's attribute blocks with value
 * and calculated modifier. Each tile is a button that rolls the check.
 */
import { h } from 'preact';
import { calcModifier } from './character-calculations.js';
import { pairedSlotField } from './attribute-pairing.js';
import { DiceIcon } from './icons/index.jsx';

export function DynamicAttributes({ ui, attributes, character = null, onRoll = null }) {
  const safe = attributes || {};
  const systemConfig = ui.state.settings.systemConfig;
  const attrs = systemConfig?.attributes ?? [];
  const slotField = pairedSlotField(systemConfig);
  const slotNames = slotField ? (character?.[slotField] ?? {}) : null;
  const roll = onRoll ?? ((label, value) => ui.rollAttributeCheck?.(label, value));

  return h('div', { class: 'stats-grid stats-grid--3col' },
    attrs.map((def) => {
      const value = safe[def.key] ?? def.default;
      const slotName = slotNames?.[def.key];
      // In paired systems an unnamed slot at the minimum is an unused
      // slot, not a stat - leave it off the sheet.
      if (slotNames && !slotName && value === (def.min ?? 0)) return null;
      const label = slotName || def.label;
      const mod = calcModifier(systemConfig, value);
      const modStr = mod === null ? '' : (mod >= 0 ? `+${mod}` : `${mod}`);
      return h('button', {
        key: def.key,
        type: 'button',
        class: 'ab',
        'aria-label': `Roll ${label}`,
        title: `Roll ${label} check`,
        'data-roll-attribute-label': label,
        'data-roll-attribute-value': value,
        onClick: () => roll(label, value),
      }, [
        h('span', { class: 'ab__label' }, label),
        h('span', { class: 'ab__value' }, value),
        h('span', { class: 'ab__mod' }, modStr),
        h('span', { class: 'ab__roll-hint', 'aria-hidden': 'true' }, [
          h(DiceIcon, {}),
          h('span', { class: 'ab__roll-hint-label' }, 'Roll'),
        ]),
      ]);
    }));
}
