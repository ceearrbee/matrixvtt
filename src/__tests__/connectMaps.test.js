/** Connecting two maps: one write makes a pin on each, and the menus offer it only where it can work. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StateManager } from '../state/StateManager.js';
import { connectableMaps, connectedMaps } from '../map/connected-maps.js';
import { showConnectMapForm } from '../map/actions/connect-map-form.js';
import { showConnectedMapMenu, showMapContextMenu } from '../map/context-menus.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

const ME = '@me:s';
const size = (name, w, h) => ({ name, width_cells: w, height_cells: h, cell_px: 50 });

/** Stands in for the bridge that mirrors each Yjs map in the app. */
function mirror(sm) {
  for (const [to, from] of [[sm.maps, sm.yjs.mapsMap], [sm.pins, sm.yjs.pinsMap]]) {
    to.clear();
    for (const [id, value] of from.entries()) to.set(id, value);
  }
}

function gmState(level = 50) {
  const sm = new StateManager({ sendStateEvent: vi.fn(async () => 'e'), userId: ME, isWidgetStub: true, roomId: '!r:s' }, null);
  sm.powerLevels = { users: { [ME]: level } };
  sm.yjs.mapsMap.set('keep', size('Keep', 20, 10));
  sm.yjs.mapsMap.set('woods', size('Woods', 8, 6));
  sm.yjs.mapsMap.set('crypt', size('Crypt', 8, 6));
  sm.activeMapId = 'keep';
  mirror(sm);
  return sm;
}
const labels = (menu) => [...menu.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent);

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { closeAllOpenModals(); document.body.innerHTML = ''; });

describe('connectMaps', () => {
  it('links both ways with GM-only pins, in one transaction', async () => {
    const sm = gmState();
    const transactions = vi.fn();
    sm.yjs.doc.on('afterTransaction', transactions);
    await sm.connectMaps('keep', 'woods', 'bottom');
    mirror(sm);
    expect(transactions).toHaveBeenCalledOnce();
    const [out, back] = [...sm.pins.values()];
    expect(out).toMatchObject({ map_id: 'keep', col: 10, row: 9, label: 'To Woods', gm_only: true, target_pin_id: back.id });
    expect(back).toMatchObject({ map_id: 'woods', col: 4, row: 0, label: 'To Keep', gm_only: true, target_pin_id: out.id });
    expect(connectedMaps(sm.pins, sm.maps, 'keep', 1)).toMatchObject([{ mapId: 'woods', side: 'bottom' }]);
    expect(connectedMaps(sm.pins, sm.maps, 'woods', 1)).toMatchObject([{ mapId: 'keep', side: 'top' }]);
  });

  it('writes what players see of the link to both pins', async () => {
    const sm = gmState();
    await sm.connectMaps('keep', 'woods', 'left', { shows_map: true, shows_trail: false });
    mirror(sm);
    for (const pin of sm.pins.values()) expect(pin).toMatchObject({ shows_map: true, shows_trail: false });
  });

  it('refuses a player', async () => {
    const sm = gmState(0);
    await expect(sm.connectMaps('keep', 'woods', 'left')).rejects.toThrow();
    expect(sm.pins.size).toBe(0);
  });

  it('offers only maps that are not connected yet', async () => {
    const sm = gmState();
    await sm.connectMaps('keep', 'woods', 'left');
    mirror(sm);
    expect(connectableMaps(sm).map(([id]) => id)).toEqual(['crypt']);
  });
});

describe('the form', () => {
  it('connects the picked map on the picked side of the map on show', async () => {
    const sm = gmState();
    const connect = vi.spyOn(sm, 'connectMaps');
    showConnectMapForm(sm);
    document.getElementById('connect-map-input').value = 'crypt';
    document.getElementById('connect-side-input').value = 'top';
    /** @type {HTMLInputElement} */ (document.getElementById('link-shows-trail')).checked = true;
    document.querySelector('#connect-map-modal form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(connect).toHaveBeenCalledWith('keep', 'crypt', 'top', { shows_map: false, shows_trail: true }));
    await vi.waitFor(() => expect(document.getElementById('connect-map-modal')).toBeNull());
  });
});

describe('the menus', () => {
  it('offers to connect a map only while one is left', () => {
    const sm = gmState();
    expect(labels(showMapContextMenu({ state: sm }, 0, 0, 1, 1))).toContain('Connect a Map…');
    sm.yjs.mapsMap.delete('woods');
    sm.yjs.mapsMap.delete('crypt');
    mirror(sm);
    expect(labels(showMapContextMenu({ state: sm }, 0, 0, 1, 1))).not.toContain('Connect a Map…');
  });

  it('offers look, put down and the move of the party on a copy', async () => {
    const sm = gmState();
    await sm.connectMaps('keep', 'woods', 'left');
    mirror(sm);
    const [copy] = connectedMaps(sm.pins, sm.maps, 'keep', 1);
    const look = vi.spyOn(sm, 'previewMap');
    const menu = showConnectedMapMenu({ state: sm }, copy, 0, 0);
    expect(labels(menu)).toEqual(['Look', 'Put down', 'Move the party here']);
    menu.querySelector('[role="menuitem"]').click();
    expect(look).toHaveBeenCalledWith('woods');
  });

  it('does not offer to put down the map that players already see', async () => {
    const sm = gmState();
    await sm.connectMaps('keep', 'woods', 'left');
    mirror(sm);
    const [copy] = connectedMaps(sm.pins, sm.maps, 'keep', 1);
    expect(labels(showConnectedMapMenu({ state: { ...sm, isGM: () => true, roomMapId: 'woods' } }, copy, 0, 0))).toEqual(['Look', 'Move the party here']);
  });
});
