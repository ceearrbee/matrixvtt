/** The modifier box in the Table look: a label you can see, a touch-sized Options button. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { DiceTray } from '../ui/table/DiceTray.jsx';
import { chaptersFor } from '../ui/table/guide/guide-topics.js';

const css = (file) => readFileSync(`${process.cwd()}/src/ui/table/${file}`, 'utf8');
const rulesFor = (sheet, selector) => [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.includes(selector)).map(([, , body]) => body);

const ui = /** @type {any} */ ({ state: { isGM: () => false, settings: { systemConfig: {} } }, rollDice: vi.fn() });
const tray = (props = {}) => h(DiceTray, { ui, entity: null, color: '', ...props });

afterEach(cleanup);

describe('the box on a phone', () => {
  it('keeps its label on the page, tied to the input', () => {
    const { container } = render(tray());
    const label = /** @type {HTMLLabelElement} */ (container.querySelector('label[for="dice-modifier"]'));
    expect(label.textContent).toBe('mod');
  });

  it('draws that label, with no rule that hides it', () => {
    const hiding = ['phone.css', 'dice-row.css'].flatMap((f) => rulesFor(css(f), '.dice-bar__mod-label')).filter((body) => /clip-path|width:\s*1px|display:\s*none/.test(body));
    expect(hiding).toEqual([]);
  });

  it('gives Options the full touch height', () => {
    const smaller = rulesFor(css('phone.css'), '.dice-tray__button').filter((body) => /min-height:\s*(\d+)px/.test(body) && Number(/min-height:\s*(\d+)px/.exec(body)?.[1]) < 44);
    expect(smaller).toEqual([]);
  });
});

describe('the guide', () => {
  it('does not say a phone has no modifier box', () => {
    const topic = chaptersFor({ isGM: false, system: 'dnd5e', ruleset: {} }).flatMap((c) => c.topics).find((t) => t.id === 'modifier');
    expect(topic?.text.join(' ')).not.toMatch(/phone/i);
    expect(topic?.text.join(' ')).toMatch(/mod/);
  });
});
