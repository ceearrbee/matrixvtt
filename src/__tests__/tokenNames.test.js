/**
 * A token reads as two letters and a short name. "Pip Harker, lookout"
 * is drawn "PH" with the label "Pip Harker"; the role stays on the sheet.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { h } from 'preact';
import { render } from '@testing-library/preact';
import { Avatar } from '../ui/Avatar.jsx';
import { shortName, initialsOf } from '../utils/format.js';
import { tokensSignal, activeMapIdSignal } from '../state/signals.js';
import { createTokensLayer } from '../map/layers/tokens.js';

describe('shortName', () => {
  it('drops everything from the first comma', () => {
    expect(shortName('Pip Harker, lookout')).toBe('Pip Harker');
    expect(shortName('Mara, cellar keeper')).toBe('Mara');
  });

  it('keeps a name with no comma, and a name that starts with one', () => {
    expect(shortName('Ordo Vane')).toBe('Ordo Vane');
    expect(shortName(', lookout')).toBe(', lookout');
    expect(shortName(null)).toBe('');
  });
});

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Pip Harker')).toBe('PH');
    expect(initialsOf('Ordo Vane, leader')).toBe('OV');
    expect(initialsOf('Aria Blackwood the Bold')).toBe('AB');
  });

  it('keeps two letters of a single word', () => {
    expect(initialsOf('Sora')).toBe('SO');
    expect(initialsOf('Mara, cellar keeper')).toBe('MA');
  });

  it('answers ? for no name', () => {
    expect(initialsOf('')).toBe('?');
    expect(initialsOf(undefined)).toBe('?');
  });
});

beforeAll(() => {
  if (HTMLCanvasElement.prototype.getContext.__stubbed) return;
  const make2dCtx = () => {
    const base = {
      canvas: null, fillStyle: '', strokeStyle: '', font: '',
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 60 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createPattern: () => ({}),
    };
    return new Proxy(base, {
      get(target, prop) { return prop in target ? target[prop] : () => undefined; },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind === '2d') { const ctx = make2dCtx(); ctx.canvas = this; return ctx; }
    return orig ? orig.call(this, kind) : null;
  };
  HTMLCanvasElement.prototype.getContext.__stubbed = true;
});

describe('token on the map', () => {
  let stage;
  let groups;
  let dispose;
  beforeEach(() => {
    tokensSignal.value = new Map();
    activeMapIdSignal.value = 'map-a';
    const container = document.createElement('div');
    document.body.appendChild(container);
    stage = new Konva.Stage({ container, width: 400, height: 300 });
    ({ dispose, groups } = createTokensLayer(stage, {
      zoom: 1,
      selectedToken: null,
      _tokenImages: new Map(),
      _colors: {},
      state: {
        isGM: () => true,
        map: { cell_px: 40, width_cells: 10, height_cells: 10 },
        fog: { revealed: [] },
        tokens: new Map(),
        settings: {},
        initiative: { active: false, order: [], current_index: 0 },
        widgetManager: { userId: '@me:x' },
      },
    }));
  });
  afterEach(() => {
    dispose?.();
    stage.destroy();
    stage.container()?.remove();
    tokensSignal.value = new Map();
    activeMapIdSignal.value = null;
  });

  it('draws PH and the label Pip Harker for "Pip Harker, lookout"', () => {
    tokensSignal.value = new Map([
      ['t1', { id: 't1', map_id: 'map-a', col: 2, row: 2, name: 'Pip Harker, lookout' }],
    ]);
    const group = groups.get('t1');
    expect(group.findOne((n) => n.attrs?.name === 'initials').text()).toBe('PH');
    expect(group.findOne((n) => n.attrs?.name === 'name').text()).toBe('Pip Harker');
  });
});

describe('avatar monogram', () => {
  it('ignores the role after the comma', () => {
    const { container } = render(h(Avatar, { name: 'Pip Harker, lookout' }));
    expect(container.querySelector('.avatar__monogram').textContent).toBe('PH');
  });
});

describe('Classic sheet header avatar', () => {
  it('shows the same initials as the token', async () => {
    const { SheetHeader } = await import('../ui/SheetHeader.jsx');
    const { container } = render(h(SheetHeader, { name: 'Pip Harker, lookout' }));
    expect(container.querySelector('.entity-avatar').textContent).toBe('PH');
  });
});
