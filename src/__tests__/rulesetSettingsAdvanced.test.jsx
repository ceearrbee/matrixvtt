/**
 * The ruleset section showed the list, the preview, a full definition
 * dump and four file buttons at once. The list and preview stay open;
 * the dump and the file buttons sit behind a collapsed Advanced fold.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { RulesetSettings } from '../ui/settings/RulesetSettings.jsx';

function mount() {
  const ui = /** @type {any} */ ({
    state: {
      settings: { system: 'dnd5e', gm_user_ids: [] },
      constructor: {
        getGameSystemPresets: () => ({
          dnd5e: { meta: { name: 'D&D 5e' }, attributes: [{ key: 'str', label: 'Strength' }] },
          fate: { meta: { name: 'Fate' } },
        }),
      },
    },
    widgetManager: { isAppClient: true, getMatrixClient: () => ({}) },
  });
  const ops = { exportRuleset: vi.fn(), importRuleset: vi.fn() };
  const refs = /** @type {any} */ ({ system: { current: null }, close: vi.fn() });
  return render(h(RulesetSettings, { ui, ops, refs })).container;
}

afterEach(cleanup);

describe('ruleset settings', () => {
  it('keeps the list and the preview visible', () => {
    const c = mount();
    for (const sel of ['.ruleset-list', '.ruleset-preview', '.ruleset-facts']) {
      expect(c.querySelector(sel), sel).toBeTruthy();
      expect(c.querySelector(sel).closest('details'), sel).toBeNull();
    }
  });

  it('puts the 4 file buttons and the full definition under a collapsed Advanced fold', () => {
    const c = mount();
    const adv = c.querySelector('details.form-section--advanced');
    expect(adv.querySelector(':scope > summary').textContent).toBe('Advanced');
    expect(adv.hasAttribute('open')).toBe(false);
    const labels = [...adv.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Export Ruleset', 'Save to library', 'Import ruleset', 'Check ruleset file']));
    expect(adv.querySelector('.rs-detail')).toBeTruthy();
  });

  it('shows no file button or definition outside the fold', () => {
    const c = mount();
    const outside = [...c.querySelectorAll('button')].filter((b) => !b.closest('details'));
    const labels = outside.map((b) => b.textContent);
    for (const gone of ['Export Ruleset', 'Save to library', 'Import ruleset', 'Check ruleset file']) {
      expect(labels, gone).not.toContain(gone);
    }
    expect([...c.querySelectorAll('.rs-detail')].filter((e) => !e.closest('details.form-section--advanced'))).toHaveLength(0);
  });
});
