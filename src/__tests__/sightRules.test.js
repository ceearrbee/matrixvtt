/** The ruleset says how much of a light is bright, and what sight in the dark is called. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/preact';
import { paintVision } from '../map/layers/fog.js';
import { getGameSystemPresets, sightRules } from '../state/rulesets.js';
import { validateRuleset } from '../engine/validateRuleset.js';
import { showTokenFormModal } from '../ui/TokenFormModal.jsx';
import { tokensSignal } from '../state/signals.js';

const presets = getGameSystemPresets();

/** Records each fill of the mask with the paint it used. */
function recordingCtx() {
  const fills = [];
  const ctx = {
    fills, fillStyle: null,
    createRadialGradient: (...circles) => ({ circles, stops: [], addColorStop(at, color) { this.stops.push([at, color]); } }),
    fill: () => fills.push(ctx.fillStyle),
    fillRect: () => fills.push(ctx.fillStyle),
  };
  for (const name of ['save', 'restore', 'beginPath', 'rect', 'moveTo', 'arc', 'lineTo', 'closePath', 'clip']) ctx[name] = vi.fn();
  return ctx;
}

function gradientsFor(systemConfig, { tokens = [], lights = [] }) {
  const ctx = recordingCtx();
  const byId = (list) => new Map(list.map((e, i) => [String(i), { map_id: 'm1', ...e }]));
  paintVision(ctx, {
    state: {
      activeMapId: 'm1', map: { width_cells: 20, height_cells: 20, cell_px: 40 },
      tokens: byId(tokens), lights: byId(lights), walls: new Map(),
      isGM: () => false, settings: { systemConfig },
    },
  });
  return ctx.fills.filter((paint) => paint?.circles);
}

const lamp = { x: 200, y: 200, radius_px: 160 };

describe('the edge of a light', () => {
  it('fades from the bright part to the same outer radius', () => {
    const [edge] = gradientsFor({ vision: { bright_share: 0.5 } }, { lights: [lamp] });
    expect(edge.circles).toEqual([200, 200, 80, 200, 200, 160]);
    expect(edge.stops[0]).toEqual([0, 'rgba(0, 0, 0, 1)']);
    expect(edge.stops.at(-1)).toEqual([1, 'rgba(0, 0, 0, 0)']);
  });

  it('fades the sight a token has in light', () => {
    const [edge] = gradientsFor({ vision: { bright_share: 0.5 } }, { tokens: [{ x: 100, y: 100, vision_radius: 20 }] });
    expect(edge.circles).toEqual([100, 100, 80, 100, 100, 160]);
  });

  it('stays hard without the block, and at a share of 1', () => {
    expect(gradientsFor(null, { lights: [lamp] })).toEqual([]);
    expect(gradientsFor({ vision: { bright_share: 1 } }, { lights: [lamp] })).toEqual([]);
  });

  it('has no dim part inside the reach of sight in the dark', () => {
    const token = { x: 100, y: 100, vision_radius: 20, darkvision_radius: 60 };
    expect(gradientsFor({ vision: { bright_share: 0.5 } }, { tokens: [token] })).toEqual([]);
  });
});

describe('sight in the dark', () => {
  it('reads name and tint from the ruleset, with the old ones as fallback', () => {
    expect(sightRules(presets.ose)).toMatchObject({ darkLabel: 'Infravision' });
    expect(sightRules(null)).toEqual({ brightShare: 1, darkLabel: 'Darkvision', darkTint: 0.45 });
  });

  it('tints the ring as strongly as the ruleset says', () => {
    const ctx = recordingCtx();
    paintVision(ctx, { state: {
      map: { width_cells: 20, height_cells: 20, cell_px: 40 }, isGM: () => false,
      tokens: new Map([['t', { x: 100, y: 100, darkvision_radius: 60 }]]),
      settings: { systemConfig: { vision: { darkvision: { tint: 0.6 } } } },
    } });
    expect(ctx.fills).toContain('rgba(70, 110, 160, 0.6)');
  });

  describe('in the token form', () => {
    beforeEach(() => { document.body.innerHTML = ''; tokensSignal.value = new Map(); });

    it('has the name the ruleset gives it', () => {
      showTokenFormModal(/** @type {any} */ ({ state: { tokens: new Map(), settings: { systemConfig: presets.ose } }, widgetManager: {} }));
      expect(screen.getByLabelText(/infravision radius/i)).toBeTruthy();
      expect(screen.queryByLabelText(/darkvision/i)).toBeNull();
    });
  });
});

describe('validateRuleset - vision', () => {
  const errorsFor = (vision) => validateRuleset({ ...presets.dnd5e, vision }).errors;

  it.each([undefined, {}, { bright_share: 0 }, { bright_share: 1, darkvision: { label: 'Cat eyes', tint: 0.2 } }])('accepts %j', (vision) => {
    expect(errorsFor(vision)).toEqual([]);
  });

  it.each([
    [[], 'vision'], ['dim', 'vision'], [null, 'vision'],
    [{ bright_share: 1.5 }, 'vision.bright_share'], [{ bright_share: '0.5' }, 'vision.bright_share'],
    [{ darkvision: 'yes' }, 'vision.darkvision'],
    [{ darkvision: { label: '' } }, 'vision.darkvision.label'], [{ darkvision: { tint: -1 } }, 'vision.darkvision.tint'],
  ])('rejects %j', (vision, field) => {
    expect(errorsFor(vision)).toEqual([expect.stringContaining(`${field} must`)]);
  });
});
