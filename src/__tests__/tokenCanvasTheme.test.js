// Token canvas styling follows the theme: the selection ring uses the
// focus accent (distinct from the turn ring), labels use Work Sans, and
// condition badges never shrink below a readable size.
import { describe, it, expect, beforeAll } from 'vitest';
import Konva from 'konva';
import { buildGroup, updateGroup } from '../map/layers/token-group.js';
import { readThemeColors } from '../map/theme-colors.js';

beforeAll(() => {
  const make2d = () => new Proxy({
    canvas: null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 0 }),
  }, {
    get(t, p) { return p in t ? t[p] : () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
  HTMLCanvasElement.prototype.getContext = function () { const c = make2d(); c.canvas = this; return c; };
});

function makeMr(colors) {
  return {
    selectedToken: 't1',
    zoom: 1,
    gridSize: 40,
    _colors: colors,
    stage: { scaleX: () => 1 },
    _turnRing: new Konva.Circle({ visible: false }),
    state: {
      map: { grid_size_px: 40 },
      settings: {},
      initiative: { active: true, current_index: 0, order: [{ token_id: 't1' }] },
    },
  };
}

const token = { id: 't1', name: 'Goblin', x: 1, y: 1, size: 1, conditions: ['poisoned'], color: '#123456' };

function child(group, name) {
  return group.findOne(`.${name}`) ?? group.find((n) => n.name() === name)[0];
}

describe('token canvas theme', () => {
  it('reads selection, turn, badge and font values from tokens', () => {
    document.documentElement.style.setProperty('--color-focus', 'rgb(1, 2, 3)');
    const colors = readThemeColors();
    expect(colors.selected).toBe('rgb(1, 2, 3)');
    expect(colors.turn).toBeTruthy();
    expect(colors.badgeBg).toBeTruthy();
    expect(colors.badgeText).toBeTruthy();
    expect(colors.labelFont).toMatch(/Work Sans/);
  });

  it('draws the selected ring in the accent and the turn ring in the turn colour', () => {
    const group = buildGroup();
    const colors = { ...readThemeColors(), selected: 'SEL', turn: 'TURN', badgeBg: 'BG', badgeText: 'FG' };
    const mr = makeMr(colors);
    updateGroup(group, token, 't1', mr);
    expect(child(group, 'selRing').stroke()).toBe('SEL');
    expect(mr._turnRing.stroke()).toBe('TURN');
    expect(mr._turnRing.visible()).toBe(true);
    expect(mr._turnRing.position()).toEqual(group.position());
    expect(child(group, 'name').fontFamily()).toMatch(/Work Sans/);
    const badge = child(group, 'condText-0');
    expect(badge.fontSize()).toBeGreaterThanOrEqual(10);
    expect(badge.fill()).toBe('FG');
    expect(child(group, 'condDot-0').fill()).toBe('BG');
  });
});
