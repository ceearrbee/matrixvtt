import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { fireEvent } from '@testing-library/preact';
import { settingsSignal, charactersSignal, tokensSignal } from '../state/signals.js';
import { selectedCharacterIdSignal, tablePhaseSignal } from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';
import { CharacterSheet } from '../ui/CharacterSheet.jsx';
import { openSettingsModal } from '../ui/Settings.jsx';
import { usesLightSheets, splitLightSections } from '../ui/sheet-light-mode.js';
import dnd5e from '../content/rulesets/dnd5e.json';

const sections = [
  { kind: 'resource_track', id: 'hp', label: 'HP', current_field: 'hp_current', light: true },
  { kind: 'conditions' },
  { kind: 'attributes', label: 'Attributes', collapsed: true, light: true },
  { kind: 'notes', label: 'Notes', collapsed: true },
];

describe('splitLightSections', () => {
  it('separates flagged sections from the rest, keeping ruleset order', () => {
    const split = splitLightSections(sections);
    expect(split.light.map((s) => s.kind)).toEqual(['resource_track', 'attributes']);
    expect(split.rest.map((s) => s.kind)).toEqual(['conditions', 'notes']);
  });

  it('opens a light section the ruleset collapses', () => {
    const attributes = splitLightSections(sections).light.find((s) => s.kind === 'attributes');
    expect(attributes.collapsed).toBe(false);
  });

  it('returns null when no section is flagged, so a custom ruleset keeps its full sheet', () => {
    expect(splitLightSections([{ kind: 'notes' }, { kind: 'conditions' }])).toBeNull();
  });

  it('reads only a true flag', () => {
    expect(splitLightSections([{ kind: 'notes', light: 'yes' }])).toBeNull();
  });
});

describe('usesLightSheets', () => {
  it('is on only for an explicit true in the room settings', () => {
    expect(usesLightSheets({ light_sheets: true })).toBe(true);
    expect(usesLightSheets({ light_sheets: 'true' })).toBe(false);
    expect(usesLightSheets({})).toBe(false);
    expect(usesLightSheets(undefined)).toBe(false);
  });
});

function mkUi(settings) {
  const characters = new Map([['pc-1', { id: 'pc-1', name: 'Aria', hp_current: 9, hp_max: 12 }]]);
  charactersSignal.value = characters;
  selectedCharacterIdSignal.value = 'pc-1';
  settingsSignal.value = settings;
  return {
    state: {
      characters,
      items: new Map(),
      tokens: new Map(),
      get settings() { return settingsSignal.value; },
      isGM: () => false,
      canEditEntity: () => false,
      hasTokenForSheet: () => false,
      getCurrentCharacter: () => characters.get('pc-1'),
      getCurrentCharacterId: () => 'pc-1',
      widgetManager: { userId: '@me:s' },
    },
    widgetManager: { userId: '@me:s' },
  };
}

function mount(ui) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CharacterSheet, { ui }), root);
  return root;
}

const headers = (root) => [...root.querySelectorAll('.section-header')].map((el) => el.textContent);

describe('CharacterSheet with light sheets on', () => {
  beforeEach(() => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    tokensSignal.value = new Map();
    document.body.innerHTML = '';
  });

  it('puts the flagged sections up front and the rest behind one Show full sheet disclosure', () => {
    const root = mount(mkUi({ light_sheets: true, systemConfig: dnd5e }));
    const full = root.querySelectorAll('details.sheet-full');
    expect(full).toHaveLength(1);
    expect(full[0].querySelector('summary').textContent).toBe('Show full sheet');
    expect(full[0].hasAttribute('open')).toBe(false);

    const outside = [...root.querySelectorAll('.char-sheet > *')].filter((el) => el !== full[0]);
    const outsideText = outside.map((el) => el.textContent).join(' ');
    expect(outsideText).toContain('HP');
    expect(outsideText).toContain('Attributes');
    expect(outsideText).not.toContain('Coinage');
    expect(full[0].textContent).toContain('Coinage');
  });

  it('shows the full sheet with no disclosure when the setting is off', () => {
    const root = mount(mkUi({ systemConfig: dnd5e }));
    expect(root.querySelector('.sheet-full')).toBeNull();
    expect(headers(root)).toContain('Coinage');
  });

  it('keeps the full sheet when the ruleset flags no light section', () => {
    const bare = { character_sheet: { sections: [{ kind: 'notes', label: 'Notes' }] } };
    const root = mount(mkUi({ light_sheets: true, systemConfig: bare }));
    expect(root.querySelector('.sheet-full')).toBeNull();
    expect(headers(root)).toContain('Notes');
  });
});

class FakeState {
  static getGameSystemPresets() { return { dnd5e: { meta: { name: 'D&D 5e' } } }; }
  constructor(extra = {}) {
    this.settings = { name: 'Room', system: 'dnd5e', gm_user_ids: [], grid_px: 50, ...extra };
    this.roomMembers = [];
  }
  isGM() { return true; }
}

describe('Settings, Light sheets', () => {
  afterEach(() => document.querySelectorAll('.modal-overlay').forEach((n) => n.remove()));

  const open = (extra) => {
    const saveSettings = vi.fn().mockResolvedValue(undefined);
    const ui = /** @type {any} */ ({ state: new FakeState(extra), widgetManager: { roomId: '!r:hs' }, chat: {} });
    openSettingsModal(ui, /** @type {any} */ ({ saveSettings }));
    return saveSettings;
  };
  const box = () => /** @type {HTMLInputElement} */ (document.querySelector('#settings-light-sheets'));
  const submit = () => document.querySelector('#settings-form')
    .dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));

  it('is a labelled checkbox that starts off', () => {
    open();
    expect(box().checked).toBe(false);
    expect(box().closest('label').textContent).toContain('Light sheets');
  });

  it('saves light_sheets true when ticked', async () => {
    const saveSettings = open();
    fireEvent.click(box());
    submit();
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalled());
    expect(saveSettings.mock.calls[0][0].settings.light_sheets).toBe(true);
  });

  it('starts ticked from the room settings and saves false when cleared', async () => {
    const saveSettings = open({ light_sheets: true });
    expect(box().checked).toBe(true);
    fireEvent.click(box());
    submit();
    await vi.waitFor(() => expect(saveSettings).toHaveBeenCalled());
    expect(saveSettings.mock.calls[0][0].settings.light_sheets).toBe(false);
  });
});
