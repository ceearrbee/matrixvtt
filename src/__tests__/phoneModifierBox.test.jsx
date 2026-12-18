/** The modifier box in the Table look: a label you can see, a touch-sized Options button, and no value applied from a hidden box. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { DiceTray } from '../ui/table/DiceTray.jsx';
import { currentDiceModifier } from '../ui/dice-helpers.js';
import { chaptersFor } from '../ui/table/guide/guide-topics.js';

const css = (file) => readFileSync(`${process.cwd()}/src/ui/table/${file}`, 'utf8');
const rulesFor = (sheet, selector) => [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.includes(selector)).map(([, , body]) => body);

const ui = /** @type {any} */ ({ state: { settings: { systemConfig: {} } }, rollDice: vi.fn() });
const tray = (props = {}) => h(DiceTray, { ui, entity: null, color: '', ...props });

afterEach(cleanup);

describe('the box on a phone', () => {
  it('keeps its label on the page, tied to the input', () => {
    const { container } = render(tray({ phone: true }));
    const label = /** @type {HTMLLabelElement} */ (container.querySelector('label[for="dice-modifier"]'));
    expect(label.textContent).toBe('mod');
  });

  it('draws that label, with no rule that hides it', () => {
    const hiding = rulesFor(css('phone.css'), '.dice-bar__mod-label').filter((body) => /clip-path|width:\s*1px|display:\s*none/.test(body));
    expect(hiding).toEqual([]);
  });

  it('gives Options the full touch height', () => {
    const smaller = rulesFor(css('phone.css'), '.dice-tray__options').filter((body) => /min-height:\s*(\d+)px/.test(body) && Number(/min-height:\s*(\d+)px/.exec(body)?.[1]) < 44);
    expect(smaller).toEqual([]);
  });
});

describe('the box on a lowered desktop', () => {
  it('is left out, so a value typed before lowering is not applied', () => {
    const view = render(tray());
    fireEvent.input(/** @type {HTMLInputElement} */ (view.container.querySelector('#dice-modifier')), { target: { value: '5' } });
    expect(currentDiceModifier()).toBe(5);
    view.rerender(tray({ low: true }));
    expect(view.container.querySelector('#dice-modifier')).toBeNull();
    expect(currentDiceModifier()).toBe(0);
  });

  it('is there while raised, and on a phone whatever the setting', () => {
    expect(render(tray()).container.querySelector('#dice-modifier')).not.toBeNull();
    cleanup();
    expect(render(tray({ phone: true, low: true })).container.querySelector('#dice-modifier')).not.toBeNull();
  });
});

describe('the guide', () => {
  it('does not say a phone has no modifier box', () => {
    const topic = chaptersFor({ isGM: false, system: 'dnd5e', ruleset: {} }).flatMap((c) => c.topics).find((t) => t.id === 'modifier');
    expect(topic?.text.join(' ')).not.toMatch(/phone/i);
    expect(topic?.text.join(' ')).toMatch(/mod/);
  });
});
