/**
 * Attribute tiles are buttons. A <div> with a click handler cannot be
 * reached by keyboard, has no role, and on a phone nothing says a tap
 * rolls. The tile now carries the skill rows' dice icon, a name like
 * "Roll Strength", and a visible "Roll" word on touch screens.
 */
import { describe, it, expect, vi } from 'vitest';
import { h } from 'preact';
import { render, fireEvent } from '@testing-library/preact';
import { readFileSync } from 'node:fs';
import { DynamicAttributes } from '../ui/DynamicAttributes.jsx';
import dnd5e from '../content/rulesets/dnd5e.json';
import risus from '../content/rulesets/risus.json';

function mount(systemConfig, character, roll = vi.fn()) {
  const ui = /** @type {any} */ ({ state: { settings: { systemConfig } } });
  return render(h(DynamicAttributes, {
    ui, attributes: character.attributes ?? {}, character, onRoll: roll,
  }));
}

const tiles = (container) => [...container.querySelectorAll('.ab')];

describe('attribute tiles', () => {
  it('are real buttons that name the roll', () => {
    const { container } = mount(dnd5e, { attributes: { str: 16 } });
    expect(tiles(container)).toHaveLength(dnd5e.attributes.length);
    for (const tile of tiles(container)) {
      expect(tile.tagName).toBe('BUTTON');
      expect(tile.getAttribute('type')).toBe('button');
    }
    expect(container.querySelector('button[aria-label="Roll Strength"]')).not.toBeNull();
  });

  it('roll with the attribute label and value when clicked', () => {
    const roll = vi.fn();
    const { container } = mount(dnd5e, { attributes: { str: 16 } }, roll);
    fireEvent.click(container.querySelector('button[aria-label="Roll Strength"]'));
    expect(roll).toHaveBeenCalledWith('Strength', 16);
  });

  it('carry the dice icon the skill rows use, hidden from screen readers', () => {
    const { container } = mount(dnd5e, { attributes: {} });
    const hint = container.querySelector('.ab .ab__roll-hint');
    expect(hint.getAttribute('aria-hidden')).toBe('true');
    expect(hint.querySelector('svg')).not.toBeNull();
  });

  it('spell out "Roll" for touch, apart from the icon', () => {
    const { container } = mount(dnd5e, { attributes: {} });
    expect(container.querySelector('.ab__roll-hint-label').textContent).toBe('Roll');
  });

  it('name a paired slot by the character\'s own label', () => {
    const character = {
      cliches: { cliche1: 'Swashbuckler' },
      attributes: { cliche1: 4, cliche2: 0, cliche3: 0, cliche4: 0, cliche5: 0, cliche6: 0 },
    };
    const { container } = mount(risus, character);
    expect(container.querySelector('button[aria-label="Roll Swashbuckler"]')).not.toBeNull();
  });
});

describe('attribute tile styles', () => {
  const css = readFileSync('src/styles.css', 'utf8');

  it('show the "Roll" word only for coarse pointers', () => {
    expect(css).toMatch(/\.ab__roll-hint-label\s*\{[^}]*display:\s*none/);
    expect(css).toMatch(/@media \(pointer: coarse\)\s*\{[^@]*\.ab__roll-hint-label\s*\{[^}]*display:\s*inline/);
  });

  it('use tokens, not hex, for the hint', () => {
    const rule = css.match(/\.ab__roll-hint\s*\{[^}]*\}/)[0];
    expect(rule).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
