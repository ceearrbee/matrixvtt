/**
 * Labels that named protocol or file-format internals now read in plain
 * words: the GM list, the environment selects, the initiative modes and
 * the ruleset checker.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { CampaignSettings } from '../ui/settings/GMSettings.jsx';
import { EnvironmentPanel } from '../ui/gm/panels/EnvironmentPanel.jsx';
import { CombatAutomationFields } from '../ui/settings/CombatAutomationFields.jsx';
import { openRulesetValidator } from '../ui/RulesetValidator.jsx';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const optionTexts = (container, id) =>
  [...container.querySelectorAll(`#${id} option`)].map((o) => o.textContent);

describe('plain labels', () => {
  it('the GM list says who can run the game, with no protocol terms', () => {
    const ui = /** @type {any} */ ({ state: { settings: { name: 'C', gm_user_ids: [], grid_px: 40 }, roomMembers: [] } });
    const refs = /** @type {any} */ (new Proxy({}, { get: (t, k) => (t[k] ??= { current: null }) }));
    const { container } = render(h(CampaignSettings, { ui, refs }));
    const group = container.querySelector('#settings-gms').parentElement;
    expect(group.querySelector('.form-label').textContent).toBe('Can run the game');
    expect(group.textContent).not.toMatch(/power level|Matrix room permissions/i);
  });

  it('environment selects show title-case words and keep the stored values', () => {
    const ui = /** @type {any} */ ({ state: { settings: { environment: {} } } });
    const { container } = render(h(EnvironmentPanel, { ui }));
    expect(optionTexts(container, 'env-time-of-day')).toEqual(['Day', 'Dusk', 'Night', 'Dawn']);
    expect(optionTexts(container, 'env-weather')).toEqual(['Clear', 'Rain', 'Fog', 'Snow', 'Storm']);
    const values = [...container.querySelectorAll('#env-weather option')].map((o) => o.getAttribute('value'));
    expect(values).toEqual(['clear', 'rain', 'fog', 'snow', 'storm']);
  });

  it('initiative modes describe what happens, not the mode name', () => {
    const { container } = render(h(CombatAutomationFields, null));
    expect(optionTexts(container, 'ca-init-mode')).toEqual([
      'Use ruleset default',
      'Everyone rolls their own',
      'One roll per side (allies, enemies)',
      'No roll, highest stat goes first',
    ]);
  });

  it('the ruleset checker opens as "Check ruleset file" and avoids the word JSON', () => {
    openRulesetValidator();
    const modal = document.getElementById('ruleset-validator-modal');
    expect(modal.textContent).toContain('Check ruleset file');
    expect(modal.textContent).not.toMatch(/JSON|spec/i);
    const labels = [...modal.querySelectorAll('button')].map((b) => b.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Check', 'Clear']));
  });
});
