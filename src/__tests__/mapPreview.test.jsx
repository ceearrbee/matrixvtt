/**
 * The GM can look at another map without moving the players. The canvas
 * follows the viewed map; the room's active map stays what players see.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { activeMapIdSignal, roomMapIdSignal, previewMapIdSignal } from '../state/signals.js';
import { setRoomMapId, setPreviewMap } from '../state/map-preview.js';
import { MapPreviewBanner } from '../ui/MapPreviewBanner.jsx';
import { lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';

beforeEach(() => {
  previewMapIdSignal.value = null;
  setRoomMapId('town');
});

describe('map preview state', () => {
  it('views the room map by default', () => {
    expect(activeMapIdSignal.value).toBe('town');
  });

  it('views the previewed map while the room map stays put', () => {
    setPreviewMap('cave');
    expect(activeMapIdSignal.value).toBe('cave');
    expect(roomMapIdSignal.value).toBe('town');
  });

  it('goes back to the room map when the preview ends', () => {
    setPreviewMap('cave');
    setPreviewMap(null);
    expect(activeMapIdSignal.value).toBe('town');
    expect(previewMapIdSignal.value).toBeNull();
  });

  it('keeps previewing when the room moves to a third map', () => {
    setPreviewMap('cave');
    setRoomMapId('forest');
    expect(activeMapIdSignal.value).toBe('cave');
  });

  it('ends the preview once players are shown the previewed map', () => {
    setPreviewMap('cave');
    setRoomMapId('cave');
    expect(previewMapIdSignal.value).toBeNull();
    expect(activeMapIdSignal.value).toBe('cave');
  });

  it('treats previewing the room map as no preview', () => {
    setPreviewMap('town');
    expect(previewMapIdSignal.value).toBeNull();
  });
});

describe('map preview banner', () => {
  let container;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    lookSignal.value = LOOKS.CLASSIC;
  });
  afterEach(() => { render(null, container); container.remove(); lookSignal.value = LOOKS.TABLE; });

  function makeUi() {
    return /** @type {any} */ ({
      state: {
        maps: new Map([['town', { name: 'Town' }], ['cave', { name: 'Cave' }]]),
        switchMap: vi.fn(async (id) => setRoomMapId(id)),
        previewMap: vi.fn((id) => setPreviewMap(id)),
      },
    });
  }

  it('shows nothing when not previewing', () => {
    render(h(MapPreviewBanner, { ui: makeUi() }), container);
    expect(container.querySelector('.map-preview-banner')).toBeNull();
  });

  it('names the map players see', () => {
    setPreviewMap('cave');
    render(h(MapPreviewBanner, { ui: makeUi() }), container);
    expect(container.querySelector('.map-preview-banner').textContent).toContain('Players see Town');
  });

  it('shows the previewed map to players', async () => {
    setPreviewMap('cave');
    const ui = makeUi();
    render(h(MapPreviewBanner, { ui }), container);
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Show to players');
    button.click();
    await Promise.resolve();
    expect(ui.state.switchMap).toHaveBeenCalledWith('cave');
    expect(roomMapIdSignal.value).toBe('cave');
  });

  it('goes back to the map players see', () => {
    setPreviewMap('cave');
    const ui = makeUi();
    render(h(MapPreviewBanner, { ui }), container);
    [...container.querySelectorAll('button')].find((b) => b.textContent === 'Stop preview').click();
    expect(ui.state.previewMap).toHaveBeenCalledWith(null);
    expect(activeMapIdSignal.value).toBe('town');
  });

  it('speaks the words of the GM screen in the Table look', async () => {
    lookSignal.value = LOOKS.TABLE;
    setPreviewMap('cave');
    const ui = makeUi();
    render(h(MapPreviewBanner, { ui }), container);
    const banner = /** @type {HTMLElement} */ (container.querySelector('.map-preview-banner'));
    expect(banner.textContent).toContain('Looking at Cave. Players see Town.');
    const named = (text) => [...banner.querySelectorAll('button')].find((b) => b.textContent === text);
    named('Put down').click();
    await Promise.resolve();
    expect(ui.state.switchMap).toHaveBeenCalledWith('cave');
    expect(named('Stop looking')).toBeTruthy();
  });
});
