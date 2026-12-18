// Every HP surface (sheet bars, initiative rows, the combat strip and the
// token bar on the map) picks its colour from one zone function whose
// thresholds live in DEFAULTS.
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup } from '@testing-library/preact';
import { DEFAULTS } from '../utils/constants.js';
import { getHPColor, hpZoneForRatio } from '../utils/format.js';
import { hpColorForRatio } from '../map/theme-colors.js';
import { buildGroup, updateGroup, partsOf } from '../map/layers/token-group.js';
import { CombatInitiativeStrip } from '../ui/CombatInitiativeStrip.jsx';
import { initiativeSignal, tokensSignal } from '../state/signals.js';

vi.mock('@dnd-kit/core', () => ({
  DndContext: (props) => h('div', null, props.children),
  useSensor: vi.fn(),
  useSensors: vi.fn(() => []),
  MouseSensor: {}, TouchSensor: {},
  KeyboardSensor: {},
  closestCenter: vi.fn(),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: vi.fn(() => ({
    attributes: {}, listeners: {}, setNodeRef: vi.fn(),
    transform: null, transition: undefined, isDragging: false,
  })),
  SortableContext: (props) => h('div', null, props.children),
  sortableKeyboardCoordinates: vi.fn(),
  verticalListSortingStrategy: vi.fn(),
  horizontalListSortingStrategy: vi.fn(),
}));

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({
      canvas: this,
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 0 }),
    }, {
      get(t, p) { return p in t ? t[p] : () => undefined; },
      set(t, p, v) { t[p] = v; return true; },
    });
  };
});

afterEach(cleanup);

const palette = { hpGood: 'G', hpWarn: 'W', hpDanger: 'D' };

describe('one HP zone function', () => {
  it('reads thresholds from DEFAULTS', () => {
    expect(DEFAULTS.HP_ZONES).toEqual({ HEALTHY: 0.5, WOUNDED: 0.25 });
  });

  it.each([
    [1, 'healthy', 'var(--color-text-success)', 'G'],
    [0.6, 'healthy', 'var(--color-text-success)', 'G'],
    [0.5, 'wounded', 'var(--color-text-warning)', 'W'],
    [0.25, 'wounded', 'var(--color-text-warning)', 'W'],
    [0.2, 'critical', 'var(--color-text-danger)', 'D'],
  ])('ratio %s is %s on every surface', (ratio, zone, cssColor, canvasColor) => {
    expect(hpZoneForRatio(ratio)).toBe(zone);
    expect(getHPColor(ratio * 100)).toBe(cssColor);
    expect(hpColorForRatio(ratio, palette)).toBe(canvasColor);
  });

  it('the initiative row colours its bar through CSS, not an inline background', () => {
    const src = readFileSync('src/ui/InitiativeEntry.jsx', 'utf8');
    expect(src).not.toMatch(/background:\$\{getHPColor/);
  });

  it.each([[80, 100], [50, 100], [25, 100], [20, 100]])(
    'the combat strip zones %s/%s HP like the shared function',
    (hp, max) => {
      const order = [{ token_id: 't1', name: 'Aria', hp_current: hp, hp_max: max }];
      const ui = {
        state: {
          isGM: () => true,
          initiative: { active: true, round: 1, current_index: 0, order },
          tokens: new Map([['t1', { id: 't1', name: 'Aria', color: '#888' }]]),
        },
        _isMyCombatTurn: () => true,
      };
      initiativeSignal.value = ui.state.initiative;
      tokensSignal.value = ui.state.tokens;
      const { container } = render(h(CombatInitiativeStrip, { ui }));
      const meter = container.querySelector('.combat-init-strip__hp-bar');
      expect(meter.getAttribute('data-zone')).toBe(hpZoneForRatio(hp / max));
    },
  );

  it.each([[10, 'G'], [5, 'W'], [3, 'W'], [2, 'D']])(
    'the token bar on the map colours %s/10 HP as %s',
    (hp, expected) => {
      const group = buildGroup();
      const mr = {
        zoom: 1,
        _colors: palette,
        stage: { scaleX: () => 1 },
        state: { map: { grid_size_px: 40 }, settings: {}, isGM: () => true, initiative: { active: false } },
      };
      updateGroup(group, { id: 't1', name: 'Goblin', x: 1, y: 1, size: 1, hp_current: hp, hp_max: 10 }, 't1', mr);
      const bar = partsOf.get(group).hpFg;
      expect(bar.visible()).toBe(true);
      expect(bar.fill()).toBe(expected);
    },
  );
});
