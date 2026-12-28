/** The objects of the shelf move, and carry words from the room. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { FILM, frameSpot, placesAt, stepTowards, wordTransform } from '../ui/table/shelf-film.js';
import { shelfWords } from '../ui/table/shelf-words.js';
import { ShelfThing } from '../ui/table/ShelfThing.jsx';
import { THING, shelfStyle } from '../ui/table/things.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { validateRuleset } from '../engine/validateRuleset.js';

const SYSTEMS = ['dnd5e', 'fate', 'gurps', 'opend6', 'ose', 'pbta', 'risus', 'savage-worlds', 'wod'];
const ruleset = (name) => JSON.parse(readFileSync(`src/content/rulesets/${name}.json`, 'utf8'));
// public/icons is built after the tests in CI, so the names come from the committed zip.
const iconIds = execFileSync('unzip', ['-Z1', 'white-transparent-game-icons.net.svg.zip'], { encoding: 'utf8' })
  .split('\n').filter((path) => path.endsWith('.svg')).map((path) => path.split('/').slice(-2).join('/').slice(0, -4));
const MARA = { id: 'c-1', type: 'pc', name: 'Mara', class_level: 'Rogue 5', hp_current: 9, hp_max: 12, armor_class: 15, speed: 30, attributes: {} };

function room({ system = 'dnd5e', character = /** @type {any} */ (MARA), pages = [], activityLog = [], settings = {} } = {}) {
  const state = {
    isGM: () => true, userId: '@gm:m', widgetManager: { userId: '@gm:m' }, tokens: new Map(), npcs: new Map(), items: new Map(), spells: new Map(),
    characters: new Map(), pages: new Map(pages.map((p) => [p.id, p])), getCurrentCharacter: () => character, canEditEntity: () => true, powerLevels: { users: { '@gm:m': 100 } },
    settings: { name: 'The Sunken Keep', systemConfig: ruleset(system), ...settings },
  };
  return /** @type {any} */ ({ state, activityLog });
}

describe('the film', () => {
  it('shows each frame at its own place in the file', () => {
    const spots = Array.from({ length: FILM.FRAMES }, (_, i) => frameSpot(i));
    expect(spots).toEqual(['0% 0%', '50% 0%', '100% 0%', '0% 100%', '50% 100%', '100% 100%']);
  });

  it('goes one frame at a time, both ways, and rests', () => {
    expect([stepTowards(0, 5), stepTowards(3, 0), stepTowards(5, 5)]).toEqual([1, 2, 5]);
  });

  it('lays words on the object in the unit of the shelf', () => {
    expect(wordTransform([3.9, 0.18, -0.18, 3.9, 44, 36])).toBe('translate(calc(44 * var(--unit)), calc(36 * var(--unit))) matrix(0.39, 0.018, -0.018, 0.39, 0, 0)');
  });

  it('keeps words in place where the set lists them once', () => {
    expect(placesAt([{ note: [1] }], 4)).toEqual({ note: [1] });
    expect(placesAt([{ a: [1] }, { a: [2] }], 1)).toEqual({ a: [2] });
    expect(placesAt(undefined, 0)).toEqual({});
  });

  it('shares the height of the shelf between its objects', () => {
    expect(shelfStyle([THING.PEOPLE, THING.TOOLS])).toBe('--count: 2; --sum: 120');
  });
});

describe('the words', () => {
  it('put the campaign and the latest scene on the folder', () => {
    const log = [{ text: 'hello' }, { isSceneRoot: true, sceneTitle: 'At the cellar door' }, { isSceneRoot: true, sceneTitle: 'The road' }];
    expect(shelfWords(room({ activityLog: log }), THING.MAPS)).toEqual({ campaign: 'The Sunken Keep', scene: 'At the cellar door' });
    expect(shelfWords(room(), THING.MAPS)).toEqual({ campaign: 'The Sunken Keep' });
  });

  it('put the note that was edited last on the pad, and no page that players read', () => {
    const page = (id, updated_at, visibility = PAGE_VISIBILITY.GM) => ({ id, title: id, author: '@gm:m', updated_at, visibility });
    const pages = [page('Old', 1), page('Flood', 5), page('Prices', 3), page('Handbook', 9, PAGE_VISIBILITY.PLAYERS)];
    expect(shelfWords(room({ pages }), THING.NOTES)).toEqual({ note: 'Flood' });
    expect(shelfWords(room(), THING.NOTES)).toEqual({});
  });

  it('put the character on the sheet, and leave it blank without one', () => {
    expect(shelfWords(room(), THING.SHEET)).toMatchObject({ name: 'Mara', class: 'Rogue 5', value1: 9 });
    expect(shelfWords(room({ character: null }), THING.SHEET)).toEqual({});
  });

  it.each(SYSTEMS)('take the numbers and the icon from the ruleset: %s', (system) => {
    const config = ruleset(system);
    expect(validateRuleset(config).errors).toEqual([]);
    const { icon, ruleset: name } = shelfWords(room({ system }), THING.GUIDE);
    expect(iconIds).toContain(icon);
    expect(name).not.toMatch(/\(/);
    expect(() => shelfWords(room({ system }), THING.SHEET)).not.toThrow();
  });

  it('leave the cover blank without a ruleset', () => {
    expect(shelfWords(room({ settings: { systemConfig: undefined } }), THING.GUIDE)).toEqual({});
  });
});

describe('an object', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.classList.remove('reduced-motion'); });

  const mount = (props = {}) => {
    const all = { ui: room(), id: THING.GUIDE, name: 'Guide', open: false, phone: false, anchor: null, onPress: () => {}, ...props };
    const view = render(h(ShelfThing, all));
    const spot = () => /** @type {HTMLElement} */ (view.container.querySelector('.shelf__frame')).style.getPropertyValue('--spot');
    const set = (more) => view.rerender(h(ShelfThing, { ...all, ...more }));
    return { ...view, spot, set, button: view.getByRole('button', { name: 'Guide' }) };
  };
  const run = (ms) => { for (let t = 0; t < ms; t += FILM.FRAME_MS) act(() => { vi.advanceTimersByTime(FILM.FRAME_MS); }); };

  it('plays its film under the pointer, and plays it back', () => {
    const { button, spot } = mount();
    fireEvent.pointerEnter(button);
    run(FILM.FRAME_MS);
    expect(spot()).toBe(frameSpot(1));
    run(400);
    expect(spot()).toBe(frameSpot(FILM.FRAMES - 1));
    fireEvent.pointerLeave(button);
    run(400);
    expect(spot()).toBe(frameSpot(0));
  });

  it('stays open while its contents are out', () => {
    const { set, spot } = mount();
    set({ open: true });
    run(400);
    expect(spot()).toBe(frameSpot(FILM.FRAMES - 1));
    set({ open: false });
    run(400);
    expect(spot()).toBe(frameSpot(0));
  });

  it('goes to the last frame at once with reduced motion', () => {
    document.documentElement.classList.add('reduced-motion');
    const { button, spot } = mount();
    fireEvent.pointerEnter(button);
    expect(spot()).toBe(frameSpot(FILM.FRAMES - 1));
  });

  it('hides its words from the name that a screen reader reads', () => {
    const { button, container } = mount();
    expect(button.querySelector('[data-word="ruleset"]').textContent).toBe('5e SRD');
    expect(container.querySelector('.shelf__film').getAttribute('aria-hidden')).toBe('true');
  });

  it('stamps a built-in icon in ink, and shows an uploaded one as a picture', () => {
    const ui = room();
    const { container, set } = mount({ ui });
    expect(container.querySelector('.shelf__icon--ink')).not.toBeNull();
    ui.state.settings.systemConfig.meta.guide_icon = 'mxc://example.org/abc';
    set({ ui: { ...ui } });
    expect(container.querySelector('img.shelf__icon')).not.toBeNull();
  });

  it('is one small picture on a phone', () => {
    const { container } = mount({ phone: true });
    expect(container.querySelector('.shelf__picture')).not.toBeNull();
    expect(container.querySelector('.shelf__film')).toBeNull();
  });
});
