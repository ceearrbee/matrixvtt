/** The sheet as a printed form, in the Table look. Classic keeps the order and the header it has. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { inFormOrder, attributeColumns, printedName } from '../ui/sheet-form.js';
import { renderSectionList } from '../ui/characterSheetSections.js';
import { renderSheetBody } from '../ui/sheet-light-mode.js';
import { SheetHeader } from '../ui/SheetHeader.jsx';
import { Spells } from '../ui/Spells.jsx';
import { lookSignal } from '../state/ui-signals.js';
import { charactersSignal, settingsSignal } from '../state/signals.js';
import { LOOKS } from '../utils/ui-constants.js';

const RULESETS = globSync('src/content/rulesets/*.json').map((path) => [basename(path, '.json'), JSON.parse(readFileSync(path, 'utf8'))]);
const dnd5e = Object.fromEntries(RULESETS).dnd5e;

const ARIA = {
  id: 'pc-1', name: 'Aria', hp_current: 9, hp_max: 12, speed: 30, attributes: { str: 10, dex: 18, con: 12, int: 14, wis: 10, cha: 16 },
  actions: [{ name: 'Dagger', attack_bonus: 7, damage: '1d4+4' }, { name: 'Hide' }], spell_ids: [],
};

function mkUi({ ruleset = dnd5e, tokens = new Map(), canEdit = true } = {}) {
  settingsSignal.value = { systemConfig: ruleset };
  charactersSignal.value = new Map([[ARIA.id, ARIA]]);
  return /** @type {any} */ ({
    state: {
      tokens, items: new Map(), spells: new Map(), characters: charactersSignal.value, settings: settingsSignal.value,
      isGM: () => false, canEditEntity: () => canEdit, getCurrentCharacter: () => ARIA, getCurrentSpells: () => [],
    },
    mapRenderer: { showConditionDialog: vi.fn() },
  });
}
const sheet = (ui, sections) => render(h('div', null, renderSheetBody(ui, ARIA, sections, false)));

beforeEach(() => { lookSignal.value = LOOKS.TABLE; });
afterEach(() => { cleanup(); lookSignal.value = LOOKS.TABLE; });

describe('the order of a form', () => {
  it('prints attributes, numbers, harm, actions and conditions, then the rest, then what is folded away', () => {
    const kinds = inFormOrder([
      { kind: 'notes', collapsed: true }, { kind: 'tagged_list' }, { kind: 'conditions' }, { kind: 'play_actions' }, { kind: 'resource_track' },
      { kind: 'stat_grid', label: 'Load' }, { kind: 'stat_grid' }, { kind: 'attributes', collapsed: true },
    ]);
    expect(kinds.map((s) => s.label ?? s.kind)).toEqual(['attributes', 'stat_grid', 'resource_track', 'play_actions', 'conditions', 'tagged_list', 'Load', 'notes']);
    expect(kinds[0].collapsed).toBe(false);
  });

  it.each(RULESETS)('loses no section of %s', (_name, ruleset) => {
    for (const { sections } of [ruleset.character_sheet, ruleset.npc_sheet].filter(Boolean)) {
      expect(inFormOrder(sections).map((s) => s.kind).sort()).toEqual(sections.map((s) => s.kind).sort());
    }
  });

  it('leaves the order of the ruleset in Classic', () => {
    const sections = [{ kind: 'conditions' }, { kind: 'attributes' }];
    const first = () => sheet(mkUi(), sections).container.querySelector('.section-header').textContent;
    expect(first()).toBe('Attributes');
    cleanup();
    lookSignal.value = LOOKS.CLASSIC;
    expect(first()).toBe('Conditions');
  });
});

describe('the attribute boxes', () => {
  it('print a short key, or the whole name', () => {
    expect([printedName('str', 'Strength'), printedName('dx', 'Dexterity'), printedName('careful', 'Careful')]).toEqual(['Str', 'DX', 'Careful']);
  });

  it('stand in one row when their names fit, else three to a row', () => {
    expect(attributeColumns(['Str', 'Dex', 'Con', 'Int', 'Wis', 'Cha'])).toBe(6);
    expect(attributeColumns(['Cool', 'Hard', 'Hot', 'Sharp', 'Weird'])).toBe(5);
    expect(attributeColumns(['Agility', 'Smarts', 'Spirit', 'Strength', 'Vigor'])).toBe(3);
    expect(attributeColumns(['Coordination', 'Physique', 'Reflexes', 'Presence'])).toBe(3);
    expect(attributeColumns(new Array(9).fill('Wits'))).toBe(3);
  });

  it('keep the whole name for a screen reader', () => {
    const { getByRole } = sheet(mkUi(), [{ kind: 'attributes' }]);
    expect(getByRole('button', { name: 'Roll Strength' }).textContent).toContain('Str');
    expect(getByRole('button', { name: 'Roll Strength' }).textContent).not.toContain('Strength');
  });
});

describe('the attacks', () => {
  const ATTACKS = [{ kind: 'play_actions', groups: [{ label: 'Attacks', source: 'character_actions' }] }];

  it('are rows with a column for the hit and one for the damage', () => {
    const { container, getByRole } = sheet(mkUi(), ATTACKS);
    expect([...container.querySelectorAll('.form-attacks__head span')].map((e) => e.textContent)).toEqual(['To hit', 'Damage']);
    const row = getByRole('button', { name: 'Use Dagger (+7 · 1d4+4)' });
    expect([...row.querySelectorAll('span')].map((e) => e.textContent)).toEqual(['Dagger', '+7', '1d4+4']);
  });

  it('have no columns where no attack has numbers', () => {
    const ui = mkUi();
    const view = render(h('div', null, renderSectionList(ui, { ...ARIA, actions: [{ name: 'Hide' }] }, ATTACKS)));
    expect(view.container.querySelector('.form-attacks__head')).toBeNull();
  });
});

describe('the conditions', () => {
  const token = { id: 'tok-1', sheet_id: 'pc-1', name: 'Aria', conditions: ['prone'] };

  it('open their dialog from the sheet when the character has a token', () => {
    const ui = mkUi({ tokens: new Map([[token.id, token]]) });
    fireEvent.click(sheet(ui, [{ kind: 'conditions' }]).getByRole('button', { name: 'Change conditions' }));
    expect(ui.mapRenderer.showConditionDialog).toHaveBeenCalledWith('tok-1');
  });

  it('cannot be changed without a token, or by someone who may not edit', () => {
    expect(sheet(mkUi(), [{ kind: 'conditions' }]).queryByRole('button')).toBeNull();
    cleanup();
    expect(sheet(mkUi({ tokens: new Map([[token.id, token]]), canEdit: false }), [{ kind: 'conditions' }]).queryByRole('button')).toBeNull();
  });
});

describe('the head of the form', () => {
  const props = { variant: 'pc', name: 'Aria', facts: [{ label: 'Class and level', value: 'Rogue 5' }, { label: 'Species', value: '' }, { label: 'Size', value: 'Small' }], more: [h('button', { key: 'act' }, 'Act as')] };

  it('writes each fact on its own line, and skips an empty one', () => {
    const { container } = render(h(SheetHeader, props));
    expect([...container.querySelectorAll('.form-line')].map((e) => e.textContent)).toEqual(['AriaName', 'Rogue 5Class and level', 'SmallSize']);
  });

  it('keeps the rare commands behind More', () => {
    const { container } = render(h(SheetHeader, props));
    expect(container.querySelector('details.sheet-more > summary').textContent).toBe('More');
    expect(container.querySelector('details.sheet-more button').textContent).toBe('Act as');
  });

  it('has the way back to the list among its words', () => {
    const onBack = vi.fn();
    const { container, getByRole } = render(h(SheetHeader, { ...props, onBack }));
    expect(container.querySelector('.entity-header__identity button')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Back to list' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('has no More without a rare command', () => {
    expect(render(h(SheetHeader, { ...props, more: [false, null] })).container.querySelector('.sheet-more')).toBeNull();
  });

  it('is one line with every button in Classic', () => {
    lookSignal.value = LOOKS.CLASSIC;
    const { container } = render(h(SheetHeader, props));
    expect(container.querySelector('.entity-subtitle').textContent).toBe('Rogue 5 · Small');
    expect(container.querySelector('.sheet-header__actions > button').textContent).toBe('Act as');
  });
});

describe('the numbers for spells', () => {
  const titles = (view) => [...view.container.querySelectorAll('.ab')].map((e) => e.getAttribute('title'));

  it('lie on the Spells tab, and the sheet keeps the rest', () => {
    const grid = dnd5e.character_sheet.sections.filter((s) => s.kind === 'stat_grid' && !s.label);
    expect(titles(sheet(mkUi(), grid))).toEqual(['AC', 'Speed', 'Init', 'Passive']);
    cleanup();
    expect(titles(render(h(Spells, { ui: mkUi() })))).toEqual(['Prof', 'Spell DC', 'Spell Atk']);
  });
});
