/**
 * DynamicAttributes - Preact replacement for `renderDynamicAttributes`.
 * Renders the active ruleset's attribute blocks with value
 * and calculated modifier. Each tile is a button that rolls the check.
 */
import { h } from 'preact';
import { calcModifier } from './character-calculations.js';
import { pairedSlotField } from './attribute-pairing.js';
import { DiceIcon } from './icons/index.jsx';
import { tableLookOn } from './look.js';
import { attributeColumns, printedName } from './sheet-form.js';

/** The attributes a sheet shows: name, value and signed modifier ('' where the system has none). */
export function attributeReadouts(systemConfig, character, attributes = character?.attributes) {
  const slotField = pairedSlotField(systemConfig);
  const slotNames = slotField ? (character?.[slotField] ?? {}) : null;
  return (systemConfig?.attributes ?? []).flatMap((def) => {
    const value = attributes?.[def.key] ?? def.default;
    const slotName = slotNames?.[def.key];
    // In paired systems an unnamed slot at the minimum is an unused
    // slot, not a stat - leave it off the sheet.
    if (slotNames && !slotName && value === (def.min ?? 0)) return [];
    const mod = calcModifier(systemConfig, value);
    return [{ key: def.key, label: slotName || def.label, value, mod: mod === null ? '' : (mod >= 0 ? `+${mod}` : `${mod}`) }];
  });
}

export function DynamicAttributes({ ui, attributes, character = null, onRoll = null }) {
  const systemConfig = ui.state.settings.systemConfig;
  const roll = onRoll ?? ((label, value) => ui.rollAttributeCheck?.(label, value, character ?? undefined));

  const readouts = attributeReadouts(systemConfig, character, attributes);
  const names = readouts.map(({ key, label }) => (tableLookOn() ? printedName(key, label) : label));

  return h('div', { class: 'stats-grid stats-grid--3col', 'data-columns': attributeColumns(names) },
    readouts.map(({ key, label, value, mod }, i) => {
      return h('button', {
        key,
        type: 'button',
        class: 'ab',
        'aria-label': `Roll ${label}`,
        title: `Roll ${label} check`,
        'data-roll-attribute-label': label,
        'data-roll-attribute-value': value,
        onClick: () => roll(label, value),
      }, [
        h('span', { class: 'ab__label' }, names[i]),
        h('span', { class: 'ab__value' }, value ?? '-'),
        h('span', { class: 'ab__mod' }, mod),
        h('span', { class: 'ab__roll-hint', 'aria-hidden': 'true' }, [
          h(DiceIcon, {}),
          h('span', { class: 'ab__roll-hint-label' }, 'Roll'),
        ]),
      ]);
    }));
}
