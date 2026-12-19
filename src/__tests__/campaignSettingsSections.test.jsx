/**
 * Campaign settings showed 13 controls flat. Basics holds the four a new
 * GM touches, Advanced holds the rest behind a collapsed fold, and Backup
 * holds every export and import, so each action exists once.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { h } from 'preact';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { CampaignSettings } from '../ui/settings/GMSettings.jsx';
import { STORAGE_KEYS } from '../utils/constants.js';

const settingsDir = resolve(import.meta.dirname, '../ui/settings');

function makeUi() {
  return /** @type {any} */ ({
    state: { settings: { name: 'C', gm_user_ids: [], grid_px: 40 }, roomMembers: [] },
    exportState: vi.fn(),
    importCampaign: vi.fn(),
    exportCharactersMarkdown: vi.fn(),
    exportNPCsMarkdown: vi.fn(),
    showImportMarkdownDialog: vi.fn(),
  });
}

function mount(ui = makeUi()) {
  const refs = /** @type {any} */ (new Proxy({}, { get: (t, k) => (t[k] ??= { current: null }) }));
  refs.close = vi.fn();
  const { container } = render(h(CampaignSettings, { ui, refs }));
  return { container, ui, refs };
}

const fold = (container, title) => [...container.querySelectorAll('details.form-section--advanced')]
  .find((d) => d.querySelector(':scope > summary')?.textContent === title);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Basics', () => {
  it('holds name, grid type, grid size and players can draw, outside any fold', () => {
    const { container } = mount();
    const basics = [...container.querySelectorAll('fieldset.form-section')]
      .find((f) => f.querySelector(':scope > legend')?.textContent === 'Basics');
    expect(basics).toBeTruthy();
    for (const id of ['settings-name', 'settings-grid-type', 'settings-grid', 'settings-players-can-draw']) {
      expect(basics.querySelector(`#${id}`), id).toBeTruthy();
      expect(basics.querySelector(`#${id}`).closest('details'), id).toBeNull();
    }
  });
});

describe('Advanced fold', () => {
  it('starts collapsed', () => {
    const adv = fold(mount().container, 'Advanced');
    expect(adv).toBeTruthy();
    expect(adv.hasAttribute('open')).toBe(false);
  });

  it('holds the GM list, combat follows map, max map size and the 3 automation controls', () => {
    const adv = fold(mount().container, 'Advanced');
    for (const sel of [
      '#settings-gms', '#settings-combat-follows-map', '#settings-max-map-dim',
      '#ca-init-mode', '#ca-auto-announce', '#ca-auto-reveal',
    ]) {
      expect(adv.querySelector(sel), sel).toBeTruthy();
    }
  });

  it('keeps those controls out of Basics', () => {
    const { container } = mount();
    const basics = [...container.querySelectorAll('fieldset.form-section')][0];
    for (const sel of ['#settings-gms', '#settings-combat-follows-map', '#settings-max-map-dim', '#ca-init-mode']) {
      expect(basics.querySelector(sel), sel).toBeNull();
    }
  });
});

describe('automation controls', () => {
  it('save to this browser as soon as they change', () => {
    const { container } = mount();
    fireEvent.click(container.querySelector('#ca-auto-reveal'));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.COMBAT_AUTOMATION) ?? '{}').auto_reveal_fog).toBe(false);
    fireEvent.change(container.querySelector('#ca-init-mode'), { target: { value: 'side' } });
    expect(localStorage.getItem(STORAGE_KEYS.INITIATIVE_MODE_OVERRIDE)).toBe('side');
  });

  it('explain themselves in a visible line, not a tooltip', () => {
    const { container } = mount();
    expect(container.querySelector('label[for="ca-init-mode"]')?.hasAttribute('title')).toBe(false);
    expect(container.querySelector('#ca-auto-reveal').closest('.form-group').querySelector('.settings-hint, .form-hint')).toBeTruthy();
  });
});

describe('fog help', () => {
  it('sits beside Auto-reveal fog, the one place fog appears in settings', () => {
    const adv = fold(mount().container, 'Advanced');
    expect(adv.querySelector('#ca-auto-reveal').closest('.form-group').querySelector('.help-icon')).toBeTruthy();
  });
});

describe('Backup fold', () => {
  it('starts collapsed and holds every export and import', () => {
    const { container } = mount();
    const backup = fold(container, 'Backup');
    expect(backup).toBeTruthy();
    expect(backup.hasAttribute('open')).toBe(false);
    const labels = [...backup.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(expect.arrayContaining([
      'Back up campaign', 'Restore from backup', 'Import pack',
      'Export characters as text', 'Export NPCs as text', 'Import characters from text',
    ]));
  });

  it('shows each action once across the whole form', () => {
    const { container } = mount();
    const text = (re) => [...container.querySelectorAll('button')].filter((b) => re.test(b.textContent));
    expect(text(/back up campaign/i)).toHaveLength(1);
    expect(text(/restore from backup/i)).toHaveLength(1);
    expect(text(/export characters/i)).toHaveLength(1);
  });

  it('runs the ui method each button names', () => {
    const { container, ui, refs } = mount();
    const click = (label) => fireEvent.click([...container.querySelectorAll('button')].find((b) => b.textContent === label));
    click('Back up campaign');
    click('Export characters as text');
    click('Export NPCs as text');
    click('Import characters from text');
    expect(ui.exportState).toHaveBeenCalledTimes(1);
    expect(ui.exportCharactersMarkdown).toHaveBeenCalledTimes(1);
    expect(ui.exportNPCsMarkdown).toHaveBeenCalledTimes(1);
    expect(ui.showImportMarkdownDialog).toHaveBeenCalledTimes(1);

    const file = new File(['{}'], 'campaign.json');
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [file] } });
    expect(refs.close).toHaveBeenCalled();
    expect(ui.importCampaign).toHaveBeenCalledWith(file);
  });
});

describe('settings files stay small', () => {
  it('keeps every file under src/ui/settings at 300 lines or fewer', () => {
    for (const name of readdirSync(settingsDir)) {
      const lines = readFileSync(resolve(settingsDir, name), 'utf8').split('\n').length;
      expect(lines, name).toBeLessThanOrEqual(300);
    }
  });
});
