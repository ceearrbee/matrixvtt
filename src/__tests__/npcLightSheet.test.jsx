import { describe, it, expect, beforeEach } from 'vitest';
import { render, h } from 'preact';
import { settingsSignal, npcsSignal, tokensSignal } from '../state/signals.js';
import { selectedNPCIdSignal, tablePhaseSignal } from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';
import { NPCSheet } from '../ui/NPCSheet.jsx';
import { showCharacterPreview, showNPCPreview } from '../ui/preview/preview-modals.js';
import dnd5e from '../content/rulesets/dnd5e.json';
import fate from '../content/rulesets/fate.json';

const goblin = { id: 'npc-1', name: 'Goblin', hp_current: 7, hp_max: 7, ac: 15, speed: '30 ft.' };

function mkUi(settings, { isGM = true } = {}) {
  const npcs = new Map([['npc-1', goblin]]);
  npcsSignal.value = npcs;
  selectedNPCIdSignal.value = 'npc-1';
  settingsSignal.value = settings;
  return {
    state: {
      npcs,
      characters: new Map([['pc-1', { id: 'pc-1', name: 'Aria', hp_current: 9, hp_max: 12 }]]),
      items: new Map(),
      tokens: new Map(),
      roomMembers: [],
      get selectedNPCId() { return selectedNPCIdSignal.value; },
      get settings() { return settingsSignal.value; },
      isGM: () => isGM,
      canEditEntity: () => isGM,
      hasTokenForSheet: () => false,
      widgetManager: { userId: '@me:s' },
    },
    widgetManager: { userId: '@me:s' },
    _calcModifier: (score) => Math.floor((score - 10) / 2),
    selectCharacterById: () => {},
    selectNPCById: () => {},
  };
}

function mount(ui) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  render(h(NPCSheet, { ui }), root);
  return root;
}

const headers = (root) => [...root.querySelectorAll('.section-header')].map((el) => el.textContent);

describe('NPCSheet with light sheets on', () => {
  beforeEach(() => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    tokensSignal.value = new Map();
    document.body.innerHTML = '';
  });

  it('puts the flagged sections up front and the rest behind Show full sheet', () => {
    const root = mount(mkUi({ light_sheets: true, systemConfig: dnd5e }));
    const full = root.querySelectorAll('details.sheet-full');
    expect(full).toHaveLength(1);
    expect(full[0].querySelector('summary').textContent).toBe('Show full sheet');
    expect(full[0].hasAttribute('open')).toBe(false);

    const outside = [...root.querySelectorAll('.npc-sheet > *')].filter((el) => el !== full[0]);
    const outsideText = outside.map((el) => el.textContent).join(' ');
    expect(outsideText).toContain('HP');
    expect(outsideText).toContain('Attributes');
    expect(outsideText).toContain('Actions');
    expect(outsideText).not.toContain('Lair Actions');
    expect(outsideText).not.toContain('Saving Throws');
    expect(full[0].textContent).toContain('Lair Actions');
    expect(full[0].textContent).toContain('Saving Throws');
  });

  it('gives the GM the disclosure and keeps the GM controls above it', () => {
    const root = mount(mkUi({ light_sheets: true, systemConfig: dnd5e }));
    expect(root.querySelector('.npc-control')).not.toBeNull();
    expect(root.querySelector('details.sheet-full')).not.toBeNull();
  });

  it('shows the full sheet with no disclosure when the setting is off', () => {
    const root = mount(mkUi({ systemConfig: dnd5e }));
    expect(root.querySelector('.sheet-full')).toBeNull();
    expect(headers(root)).toContain('Lair Actions');
  });

  it('falls back to the character sheet flags when the ruleset has no npc_sheet', () => {
    expect(fate.npc_sheet).toBeUndefined();
    const root = mount(mkUi({ light_sheets: true, systemConfig: fate }));
    expect(root.querySelectorAll('details.sheet-full')).toHaveLength(1);
  });

  it('keeps the full sheet when no npc section is flagged', () => {
    const bare = { npc_sheet: { sections: [{ kind: 'notes', label: 'Notes' }] } };
    const root = mount(mkUi({ light_sheets: true, systemConfig: bare }));
    expect(root.querySelector('.sheet-full')).toBeNull();
    expect(headers(root)).toContain('Notes');
  });
});

describe('sheet preview popups with light sheets on', () => {
  beforeEach(() => {
    tablePhaseSignal.value = UI_MODES.COMBAT;
    document.body.innerHTML = '';
  });

  const flagged = [
    { kind: 'resource_track', id: 'hp', label: 'HP', current_field: 'hp_current', light: true },
    { kind: 'notes', label: 'Notes', collapsed: true },
  ];

  it('splits a preview that falls back to the sheet sections', () => {
    const ui = mkUi({ light_sheets: true, systemConfig: { character_sheet: { sections: flagged } } });
    showCharacterPreview(ui, 'pc-1');
    const body = document.querySelector('.preview-modal__body');
    const full = body.querySelector('details.sheet-full');
    expect(full.querySelector('summary').textContent).toBe('Show full sheet');
    expect(full.textContent).toContain('Notes');
  });

  it('splits an NPC preview the same way', () => {
    const ui = mkUi({ light_sheets: true, systemConfig: { npc_sheet: { sections: flagged } } });
    showNPCPreview(ui, 'npc-1');
    expect(document.querySelector('.preview-modal__body details.sheet-full')).not.toBeNull();
  });

  it('leaves a preview with its own unflagged sections whole', () => {
    const ui = mkUi({
      light_sheets: true,
      systemConfig: { character_preview: { sections: [{ kind: 'notes', label: 'Notes' }] } },
    });
    showCharacterPreview(ui, 'pc-1');
    expect(document.querySelector('.preview-modal__body .sheet-full')).toBeNull();
  });

  it('shows the full preview when the setting is off', () => {
    const ui = mkUi({ systemConfig: { character_sheet: { sections: flagged } } });
    showCharacterPreview(ui, 'pc-1');
    expect(document.querySelector('.preview-modal__body .sheet-full')).toBeNull();
  });
});
