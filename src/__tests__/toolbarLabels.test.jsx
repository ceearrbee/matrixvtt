/**
 * Toolbar text labels: on for touch and wide screens, off otherwise, and
 * a per-user setting that overrides both.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, act } from '@testing-library/preact';
import { h } from 'preact';
import { toolbarLabelsSignal, activeToolGroupSignal } from '../state/ui-signals.js';
import { TOOL_GROUPS } from '../utils/constants.js';
import { fogSignal, activeMapIdSignal } from '../state/signals.js';
import {
  toolbarLabelsShown, readToolbarLabels, hydrateToolbarLabels, setToolbarLabels,
} from '../ui/toolbar-labels.js';
import { AccessibilityPanel } from '../ui/AccessibilityPanel.jsx';
import { DrawToolbar } from '../ui/DrawToolbar.jsx';

const ME = '@me:m';

// A native change event: under preact/compat (loaded by the app's toast
// library) the testing library's fireEvent.change does not reach onChange.
function choose(select, value) {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function stubMedia({ coarse = false, wide = false } = {}) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('pointer: coarse') ? coarse : query.includes('min-width: 1024px') ? wide : false,
    addEventListener() {}, removeEventListener() {},
  }));
}

beforeEach(() => {
  localStorage.clear();
  toolbarLabelsSignal.value = 'auto';
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('toolbarLabelsShown', () => {
  it('follows touch and width when left on auto', () => {
    expect(toolbarLabelsShown('auto', { coarse: false, wide: false })).toBe(false);
    expect(toolbarLabelsShown('auto', { coarse: true, wide: false })).toBe(true);
    expect(toolbarLabelsShown('auto', { coarse: false, wide: true })).toBe(true);
  });

  it('lets the setting override both ways', () => {
    expect(toolbarLabelsShown('on', { coarse: false, wide: false })).toBe(true);
    expect(toolbarLabelsShown('off', { coarse: true, wide: true })).toBe(false);
  });
});

describe('the stored setting', () => {
  it('is kept per user', () => {
    setToolbarLabels(ME, 'on');
    expect(readToolbarLabels(ME)).toBe('on');
    expect(readToolbarLabels('@other:m')).toBe('auto');
    expect(localStorage.getItem(`vtt:toolbar-labels::${ME}`)).toBe('on');
  });

  it('hydrates the signal for the signed-in user', () => {
    setToolbarLabels(ME, 'off');
    toolbarLabelsSignal.value = 'auto';
    hydrateToolbarLabels(ME);
    expect(toolbarLabelsSignal.value).toBe('off');
  });

  it('ignores a stored value it does not know', () => {
    localStorage.setItem(`vtt:toolbar-labels::${ME}`, 'loud');
    expect(readToolbarLabels(ME)).toBe('auto');
  });
});

describe('Settings control', () => {
  const ui = { widgetManager: { userId: ME } };

  it('offers Automatic, Always show and Never show', () => {
    const { container } = render(h(AccessibilityPanel, { ui }));
    const select = container.querySelector('#acc-toolbar-labels');
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Automatic (touch and wide screens)', 'Always show', 'Never show',
    ]);
    expect(container.querySelector('label[for="acc-toolbar-labels"]').textContent).toBe('Toolbar labels');
  });

  it('saves the choice for this user and moves the toolbar at once', () => {
    const { container } = render(h(AccessibilityPanel, { ui }));
    choose(container.querySelector('#acc-toolbar-labels'), 'on');
    expect(readToolbarLabels(ME)).toBe('on');
    expect(toolbarLabelsSignal.value).toBe('on');
  });

  it('shows the stored choice when it opens', () => {
    setToolbarLabels(ME, 'off');
    const { container } = render(h(AccessibilityPanel, { ui }));
    expect(container.querySelector('#acc-toolbar-labels').value).toBe('off');
  });
});

describe('labels on the toolbar', () => {
  const ui = {
    state: { isGM: () => false, canDraw: () => true },
    widgetManager: { userId: ME },
  };

  it('puts the name and the key next to each tool when labels are on', () => {
    stubMedia({ wide: true });
    const { container } = render(h(DrawToolbar, { ui }));
    const pointer = container.querySelector('.dtb-btn[data-tool="pointer"] .dtb-btn__label');
    expect(pointer.textContent).toBe('SelectV');
    expect(pointer.querySelector('kbd').textContent).toBe('V');
  });

  it('shows labels on a touch screen at any width', () => {
    stubMedia({ coarse: true });
    const { container } = render(h(DrawToolbar, { ui }));
    expect(container.querySelector('.dtb-btn__label')).not.toBeNull();
  });

  it('shows icons only on a narrow mouse screen', () => {
    stubMedia();
    const { container } = render(h(DrawToolbar, { ui }));
    expect(container.querySelector('.dtb-btn__label')).toBeNull();
  });

  it('obeys the setting over the screen', () => {
    stubMedia({ wide: true });
    toolbarLabelsSignal.value = 'off';
    const { container } = render(h(DrawToolbar, { ui }));
    expect(container.querySelector('.dtb-btn__label')).toBeNull();
  });

  it('keeps the accessible name when the label shows', () => {
    stubMedia({ wide: true });
    const { container } = render(h(DrawToolbar, { ui }));
    expect(container.querySelector('.dtb-btn[data-tool="pointer"]').getAttribute('aria-label')).toMatch(/Select/);
  });

  it('shows the same key the tooltip names, in every group', () => {
    stubMedia({ wide: true });
    const gm = { ...ui, state: { isGM: () => true, canDraw: () => true } };
    let seen = 0;
    for (const group of Object.values(TOOL_GROUPS)) {
      activeToolGroupSignal.value = group;
      const { container, unmount } = render(h(DrawToolbar, { ui: gm }));
      for (const btn of container.querySelectorAll('.dtb-btn[data-tool]')) {
        const key = btn.querySelector('kbd')?.textContent;
        if (!key || btn.dataset.tool.startsWith('fog-brush')) continue;
        expect(btn.getAttribute('title'), btn.dataset.tool).toContain(`(${key})`);
        seen += 1;
      }
      unmount();
    }
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    expect(seen).toBeGreaterThanOrEqual(10);
  });

  // WCAG 2.5.3 Label in Name: what a button says on screen is how it starts
  // for assistive technology, so voice control can say what it sees.
  it('starts every accessible name with the visible label, in every group', () => {
    stubMedia({ wide: true });
    const gm = { ...ui, state: { isGM: () => true, canDraw: () => true } };
    let checked = 0;
    for (const group of Object.values(TOOL_GROUPS)) {
      activeToolGroupSignal.value = group;
      const { container, unmount } = render(h(DrawToolbar, { ui: gm }));
      for (const btn of container.querySelectorAll('.dtb-btn')) {
        const label = btn.querySelector('.dtb-btn__label');
        if (!label) continue;
        const visible = label.firstChild.textContent.trim().toLowerCase();
        const name = (btn.getAttribute('aria-label') ?? '').toLowerCase();
        expect(name.startsWith(visible), `"${name}" should start with "${visible}"`).toBe(true);
        checked += 1;
      }
      unmount();
    }
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    expect(checked).toBeGreaterThanOrEqual(20);
  });

  it('keeps the fog toggle name the same while aria-pressed flips', () => {
    stubMedia({ wide: true });
    const gm = { ...ui, state: { isGM: () => true, canDraw: () => true } };
    activeToolGroupSignal.value = TOOL_GROUPS.GM;
    const { container } = render(h(DrawToolbar, { ui: gm }));
    const toggle = () => container.querySelector('[data-scene-action="toggle-fog"]');
    const name = toggle().getAttribute('aria-label');
    const visible = toggle().querySelector('.dtb-btn__label').firstChild.textContent;
    const before = toggle().getAttribute('aria-pressed');
    act(() => { fogSignal.value = new Map([[activeMapIdSignal.value ?? 'x', { mode: 'visible', revealed: [] }]]); activeMapIdSignal.value = activeMapIdSignal.value ?? 'x'; });
    expect(toggle().getAttribute('aria-label')).toBe(name);
    expect(toggle().querySelector('.dtb-btn__label').firstChild.textContent).toBe(visible);
    expect(toggle().getAttribute('aria-pressed')).not.toBe(before);
    activeToolGroupSignal.value = TOOL_GROUPS.NAVIGATION;
    activeMapIdSignal.value = null;
    fogSignal.value = new Map();
  });
});
