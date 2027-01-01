/** A token's height above the ground, and a picture that turns with its facing. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, cleanup } from '@testing-library/preact';
import { buildGroup, updateGroup, partsOf } from '../map/layers/token-group.js';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { createToken } from '../ui/tokens-panel.js';
import { describeToken } from '../map/token-cycle.js';
import { validateToken } from '../utils/schemas/actors.js';

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({ canvas: this, measureText: () => ({ width: 20 }), getImageData: () => ({ data: new Uint8ClampedArray(4) }) }, { get: (t, p) => (p in t ? t[p] : () => undefined), set: (t, p, v) => { t[p] = v; return true; } });
  };
});

const base = { id: 't1', map_id: 'm', sheet_id: null, name: 'Owl', type: 'npc', col: 1, row: 1, size: 1 };
const picture = Object.assign(document.createElement('canvas'), { complete: true, naturalWidth: 10, width: 10, height: 10 });

function drawn(token) {
  const mr = {
    zoom: 1, _colors: {}, _tokenImages: new Map([[token.image_url, picture]]),
    state: { isGM: () => true, map: { cell_px: 40 }, settings: {}, tokens: new Map(), initiative: {} },
  };
  const group = buildGroup();
  updateGroup(group, { ...base, ...token }, 't1', mr);
  return partsOf.get(group);
}

describe('the height badge', () => {
  it.each([[30, '↑30 ft'], [-10, '↓10 ft']])('at %i reads %s', (elevation, text) => {
    const { height } = drawn({ elevation });
    expect(height.visible()).toBe(true);
    expect(height.getText().text()).toBe(text);
  });

  it.each([[undefined], [0], [null], ['9']])('is absent at %s', (elevation) => {
    expect(drawn({ elevation }).height.visible()).toBe(false);
  });
});

describe('the facing of a picture', () => {
  it('turns the picture with its bottom edge forward and hides the arrow', () => {
    const { sprite, facing } = drawn({ image_url: 'data:image/png;base64,AA', facing: Math.PI, turn_picture: true });
    expect(sprite.visible()).toBe(true);
    expect(sprite.rotation()).toBeCloseTo(90);
    expect(facing.visible()).toBe(false);
  });

  it('keeps the arrow and an upright picture without the switch', () => {
    const { sprite, facing } = drawn({ image_url: 'data:image/png;base64,AA', facing: Math.PI });
    expect(sprite.rotation()).toBe(0);
    expect(facing.visible()).toBe(true);
  });

  it('keeps the arrow on a token without a picture, and an upright picture without a facing', () => {
    expect(drawn({ facing: 1, turn_picture: true }).facing.visible()).toBe(true);
    expect(drawn({ image_url: 'data:image/png;base64,AA', turn_picture: true }).sprite.rotation()).toBe(0);
  });
});

describe('setting them', () => {
  let ui;
  beforeEach(() => {
    document.body.innerHTML = '';
    const tokens = new Map([['t1', { ...base, elevation: 15, turn_picture: true, owner_user_id: '@me:s' }]]);
    ui = {
      state: { tokens, isGM: () => false, settings: {}, updateToken: vi.fn().mockResolvedValue(), widgetManager: { userId: '@me:s' } },
      updateToken: vi.fn().mockResolvedValue(true), widgetManager: { userId: '@me:s' }, _toast: vi.fn(),
    };
  });
  afterEach(cleanup);

  it('works in the token form', async () => {
    showTokenFormModal(ui, 't1');
    const field = screen.getByLabelText(/height above ground/i);
    expect(field.value).toBe('15');
    expect(screen.getByLabelText(/turn the picture/i).checked).toBe(true);
    fireEvent.input(field, { target: { value: '-20' } });
    fireEvent.submit(document.getElementById('token-form'));
    await vi.waitFor(() => expect(ui.updateToken).toHaveBeenCalled());
    expect(ui.updateToken.mock.calls[0][1]).toMatchObject({ elevation: -20, turn_picture: true });
  });

  it('takes a blank field as the ground', async () => {
    showTokenFormModal(ui, 't1');
    fireEvent.input(screen.getByLabelText(/height above ground/i), { target: { value: '' } });
    fireEvent.submit(document.getElementById('token-form'));
    await vi.waitFor(() => expect(ui.updateToken).toHaveBeenCalled());
    expect(ui.updateToken.mock.calls[0][1].elevation).toBe(0);
  });

  it('reaches a new token', async () => {
    const saved = [];
    ui.state.updateToken = vi.fn(async (_id, t) => { saved.push(t); });
    ui.state.activeMapId = 'm';
    ui.updateMapPanel = vi.fn();
    await createToken(ui, { ...base, elevation: 5, turn_picture: true });
    expect(saved[0]).toMatchObject({ elevation: 5, turn_picture: true });
  });
});

it('is spoken with the token', () => {
  const state = { isGM: () => true, settings: {}, tokens: new Map(), map: { cell_px: 40 } };
  expect(describeToken(state, { ...base, elevation: 30 })).toContain('30 ft up');
  expect(describeToken(state, { ...base, elevation: -5 })).toContain('5 ft down');
  expect(describeToken(state, base)).not.toContain('ft');
});

it('is checked by the token schema', () => {
  expect(() => validateToken({ ...base, elevation: -10, turn_picture: false })).not.toThrow();
  expect(() => validateToken({ ...base, elevation: 'high' })).toThrow();
  expect(() => validateToken({ ...base, turn_picture: 1 })).toThrow();
});
