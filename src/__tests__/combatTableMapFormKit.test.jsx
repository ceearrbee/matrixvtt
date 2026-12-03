/**
 * Phase F item 4: the map form, the table form and the damage and
 * condition dialogs on the shared form kit.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render } from '@testing-library/preact';
import { h } from 'preact';
import { showDamageDialog, showConditionDialog } from '../map/actions/combat.js';
import { showTableForm } from '../ui/tables/TableFormModal.jsx';
import { MapFormPanel } from '../ui/MapForm.jsx';
import { submitMapForm } from '../ui/MapsPanel.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { withFacade } from './helpers/withFacade.js';

async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

const footerLabels = (root) =>
  [...root.querySelectorAll('.form-footer button')].map((b) => b.textContent);

function makeMr() {
  const token = { id: 'tok-1', name: 'Goblin', hp_current: 10, hp_max: 10, conditions: [], condition_durations: {} };
  return /** @type {any} */ ({
    state: {
      tokens: new Map([[token.id, token]]),
      characters: new Map(), npcs: new Map(), spells: new Map(),
      updateToken: vi.fn().mockResolvedValue(true),
      settings: { systemConfig: { conditions: [{ key: 'prone', label: 'Prone' }] } },
    },
  });
}

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { closeAllOpenModals(); });

describe('damage dialog on the kit', () => {
  it('is a form with Cancel then a plain verb submit', () => {
    showDamageDialog(makeMr(), 'tok-1');
    const form = document.querySelector('#dmg-modal form');
    expect(form).toBeTruthy();
    expect(footerLabels(form)).toEqual(['Cancel', 'Apply damage']);
  });

  it('shows a zero amount as a field error and keeps the dialog open', async () => {
    const mr = makeMr();
    showDamageDialog(mr, 'tok-1');
    fireEvent.input(document.getElementById('dmg-amount'), { target: { value: '0' } });
    fireEvent.submit(document.querySelector('#dmg-modal form'));
    await settle();
    expect(document.getElementById('dmg-amount').getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById('dmg-modal')).toBeTruthy();
    expect(mr.state.updateToken).not.toHaveBeenCalled();
  });

  it('applies the amount on Enter through the form submit', async () => {
    const mr = makeMr();
    showDamageDialog(mr, 'tok-1');
    fireEvent.input(document.getElementById('dmg-amount'), { target: { value: '4' } });
    fireEvent.submit(document.querySelector('#dmg-modal form'));
    await settle();
    expect(mr.state.updateToken).toHaveBeenCalledWith('tok-1', expect.objectContaining({ hp_current: 6 }));
    expect(document.getElementById('dmg-modal')).toBeNull();
  });
});

describe('condition dialog on the kit', () => {
  it('says in a visible line that blank rounds never expire', () => {
    showConditionDialog(makeMr(), 'tok-1');
    fireEvent.click(document.querySelector('.cond-check[value="prone"]'));
    const rounds = document.querySelector('.cond-duration[data-condition="prone"]');
    expect(rounds.hasAttribute('title')).toBe(false);
    const help = document.getElementById(rounds.getAttribute('aria-describedby'));
    expect(help.textContent).toMatch(/blank means it never expires/i);
  });

  it('asks before discarding ticked conditions', () => {
    showConditionDialog(makeMr(), 'tok-1');
    act(() => { fireEvent.click(document.querySelector('.cond-check[value="prone"]')); });
    act(() => { document.querySelector('#cond-modal .modal-close').click(); });
    expect(document.querySelector('#cond-modal-discard-confirm')).toBeTruthy();
  });

  it('has Cancel then Save conditions in a form footer', () => {
    showConditionDialog(makeMr(), 'tok-1');
    expect(footerLabels(document.querySelector('#cond-modal form'))).toEqual(['Cancel', 'Save conditions']);
  });
});

describe('table form on the kit', () => {
  function makeUi() {
    const state = withFacade({
      isGM: () => true, tables: new Map(), items: new Map(),
      sendStateEvent: vi.fn().mockResolvedValue({}),
    });
    return { state, _toast: vi.fn(), _log: vi.fn() };
  }

  it('explains weight in a visible line', () => {
    showTableForm(makeUi());
    expect(document.querySelector('#table-form-modal').textContent).toMatch(/twice as likely/i);
  });

  it('shows a missing name next to the field, without a toast', async () => {
    const ui = makeUi();
    showTableForm(ui);
    fireEvent.submit(document.getElementById('table-form'));
    await settle();
    expect(document.getElementById('table-name').getAttribute('aria-invalid')).toBe('true');
    expect(ui._toast).not.toHaveBeenCalled();
  });

  it('shows an empty entry list inline, without a toast', async () => {
    const ui = makeUi();
    showTableForm(ui);
    fireEvent.input(document.getElementById('table-name'), { target: { value: 'Loot' } });
    fireEvent.submit(document.getElementById('table-form'));
    await settle();
    expect(document.querySelector('#table-form-modal [role="alert"]').textContent).toMatch(/at least one entry/i);
    expect(ui._toast).not.toHaveBeenCalled();
    expect(ui.state.sendStateEvent).not.toHaveBeenCalledWith(EVENT_TYPES.TABLE, expect.anything(), expect.anything());
  });

  it('has Cancel then Save table in a form footer', () => {
    showTableForm(makeUi());
    expect(footerLabels(document.getElementById('table-form'))).toEqual(['Cancel', 'Save table']);
  });
});

describe('map form on the kit', () => {
  const map = { id: 'map-1', name: 'Tavern', width_cells: 20, height_cells: 15, cell_px: 40, layers: [{ name: 'Roof', image_url: 'https://x/roof.png' }] };
  const ui = /** @type {any} */ ({ state: { isGM: () => true } });

  it('has Cancel then Save map, and Cancel closes', () => {
    const onCancel = vi.fn();
    const { container } = render(h(MapFormPanel, {
      ui, selectedMap: map, isNewMode: false, selectedId: 'map-1', onSaved: vi.fn(), onCancel, submit: vi.fn(),
    }));
    expect(footerLabels(container)).toEqual(['Cancel', 'Save map']);
    container.querySelector('.form-footer button').click();
    expect(onCancel).toHaveBeenCalled();
  });

  it('explains cell size in a visible help line', () => {
    const { container } = render(h(MapFormPanel, {
      ui, selectedMap: map, isNewMode: false, selectedId: 'map-1', onSaved: vi.fn(), onCancel: vi.fn(), submit: vi.fn(),
    }));
    const px = container.querySelector('#map-cell-px');
    expect(container.querySelector(`#${px.getAttribute('aria-describedby')}`).textContent).toMatch(/pixels/i);
  });

  it('gives each layer input a visible label', () => {
    const { container } = render(h(MapFormPanel, {
      ui, selectedMap: map, isNewMode: false, selectedId: 'map-1', onSaved: vi.fn(), onCancel: vi.fn(), submit: vi.fn(),
    }));
    for (const input of container.querySelectorAll('.map-layer-card input:not([type="checkbox"])')) {
      expect(container.querySelector(`label[for="${input.id}"]`)).toBeTruthy();
    }
  });

  it('reads layers only from layer cards, not from section fieldsets', async () => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <fieldset class="form-section">
        <input id="map-name" value="Keep" />
        <input id="map-width" value="10" /><input id="map-height" value="12" /><input id="map-cell-px" value="40" />
        <fieldset class="map-layer-card">
          <input class="layer-name" value="Roof" /><input class="layer-url" value="https://x/roof.png" />
        </fieldset>
      </fieldset>`;
    const state = { createMap: vi.fn().mockResolvedValue(undefined), updateMap: vi.fn() };
    await submitMapForm({ _toast: vi.fn(), state }, wrapper, '__new__');
    expect(state.createMap.mock.calls[0][0].layers).toHaveLength(1);
  });
});
