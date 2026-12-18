/**
 * LogContainer swaps the log for a 32px "Show log" strip while the GM
 * has a scene-edit or fog tool active.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, h } from 'preact';

vi.mock('../ui/LogPanel.jsx', () => ({
  LogPanel: () => h('div', { 'data-stub': 'log-panel' }, h('input', { 'data-stub': 'log-input' })),
}));
vi.mock('../ui/ScenesForum.jsx', () => ({ ScenesForum: () => h('div', { 'data-stub': 'scenes' }) }));

const { LogContainer } = await import('../ui/LogContainer.jsx');
const {
  activeMapToolSignal, oneShotMapModeSignal, logCollapsedSignal, resetUiSignals, bumpLogVersion,
  activeChannelSignal,
} = await import('../state/ui-signals.js');
const { CHANNEL_KEYS } = await import('../utils/constants.js');
const { act } = await import('preact/test-utils');

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const ui = (isGM) => /** @type {any} */ ({ state: { isGM: () => isGM } });
const strip = (host) => host.querySelector('.log-strip');

describe('LogContainer scene view', () => {
  let host;
  beforeEach(() => { resetUiSignals(); host = document.createElement('div'); document.body.appendChild(host); });
  afterEach(() => { render(null, host); host.remove(); resetUiSignals(); });

  it('has a way back from a picked scene to the live log', async () => {
    const back = () => /** @type {HTMLButtonElement} */ (host.querySelector('.log-container__back'));
    render(h(LogContainer, { ui: ui(false) }), host);
    expect(back()).toBeNull();

    activeChannelSignal.value = `${CHANNEL_KEYS.SCENE_PREFIX}evt-1`;
    await flush();
    expect(host.querySelector('[data-stub="scenes"]')).not.toBeNull();

    back().click();
    await flush();
    expect(activeChannelSignal.value).toBe(CHANNEL_KEYS.LIVE);
    expect(host.querySelector('[data-stub="log-panel"]')).not.toBeNull();
    expect(document.activeElement).toBe(host.querySelector('.log-container__content'));
  });
});

describe('LogContainer collapse', () => {
  let host;
  beforeEach(() => {
    resetUiSignals();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    vi.unstubAllGlobals();
    resetUiSignals();
  });

  async function mount(isGM) {
    render(h(LogContainer, { ui: ui(isGM) }), host);
    await flush();
  }

  it('shows the log and no strip on the pointer tool', async () => {
    await mount(true);
    expect(host.querySelector('[data-stub="log-panel"]')).not.toBeNull();
    expect(strip(host)).toBeNull();
  });

  it('collapses to a Show log strip when the GM picks the wall tool', async () => {
    await mount(true);
    activeMapToolSignal.value = 'wall';
    await flush();
    expect(strip(host)).not.toBeNull();
    expect(strip(host).textContent).toBe('Show log');
    expect(host.querySelector('.log-container').getAttribute('data-collapsed')).toBe('true');
    expect(host.querySelector('[data-stub="log-panel"]')).toBeNull();
  });

  it('collapses for an armed fog reveal', async () => {
    await mount(true);
    oneShotMapModeSignal.value = { kind: 'area', mode: 'reveal' };
    await flush();
    expect(strip(host)).not.toBeNull();
  });

  it('never collapses when the shell turns folding off', async () => {
    render(h(LogContainer, { ui: ui(true), fold: false }), host);
    activeMapToolSignal.value = 'wall';
    await flush();
    expect(strip(host)).toBeNull();
  });

  it('never collapses for a player', async () => {
    await mount(false);
    activeMapToolSignal.value = 'wall';
    await flush();
    expect(strip(host)).toBeNull();
    expect(host.querySelector('[data-stub="log-panel"]')).not.toBeNull();
  });

  it('does not collapse on a phone, where map and log never share the screen', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true, addEventListener: () => {}, removeEventListener: () => {},
    }));
    await mount(true);
    activeMapToolSignal.value = 'wall';
    await flush();
    expect(strip(host)).toBeNull();
  });

  it('Show log reopens the log and keeps it open until the tool changes', async () => {
    await mount(true);
    activeMapToolSignal.value = 'wall';
    await flush();
    strip(host).click();
    await flush();
    expect(strip(host)).toBeNull();
    expect(host.querySelector('[data-stub="log-panel"]')).not.toBeNull();

    activeMapToolSignal.value = 'pointer';
    await flush();
    activeMapToolSignal.value = 'wall';
    await flush();
    expect(strip(host)).not.toBeNull();
  });

  it('restores the log when a non-edit tool is picked', async () => {
    await mount(true);
    activeMapToolSignal.value = 'light';
    await flush();
    activeMapToolSignal.value = 'pointer';
    await flush();
    expect(strip(host)).toBeNull();
    expect(logCollapsedSignal.value).toBe(false);
    expect(host.querySelector('.log-container').hasAttribute('data-collapsed')).toBe(false);
  });

  describe('focus', () => {
    it('moves to Show log when focus was inside the log', async () => {
      await mount(true);
      /** @type {HTMLElement} */ (host.querySelector('[data-stub="log-input"]')).focus();
      expect(document.activeElement).toBe(host.querySelector('[data-stub="log-input"]'));
      activeMapToolSignal.value = 'wall';
      await flush();
      expect(document.activeElement).toBe(strip(host));
    });

    it('stays put when focus was outside the log', async () => {
      const mapButton = document.createElement('button');
      document.body.appendChild(mapButton);
      await mount(true);
      mapButton.focus();
      activeMapToolSignal.value = 'wall';
      await flush();
      expect(strip(host)).not.toBeNull();
      expect(document.activeElement).toBe(mapButton);
      mapButton.remove();
    });

    it('moves into the log after Show log so focus is not dropped', async () => {
      await mount(true);
      activeMapToolSignal.value = 'wall';
      await flush();
      strip(host).focus();
      strip(host).click();
      await flush();
      expect(host.querySelector('.log-container').contains(document.activeElement)).toBe(true);
    });

    it('does not take focus from the map when the log restores', async () => {
      const mapButton = document.createElement('button');
      document.body.appendChild(mapButton);
      await mount(true);
      activeMapToolSignal.value = 'wall';
      await flush();
      mapButton.focus();
      activeMapToolSignal.value = 'pointer';
      await flush();
      expect(document.activeElement).toBe(mapButton);
      mapButton.remove();
    });
  });
});

describe('unread count on the folded strip', () => {
  let host;
  let fold;
  const entry = (n) => ({ kind: 'chat', text: `e${n}`, eventId: `$e${n}` });
  const makeUi = (activityLog = []) => /** @type {any} */ ({ activityLog, state: { isGM: () => true } });
  const logEntry = (log, n) => { log.unshift(entry(n)); bumpLogVersion(); };
  const region = () => host.querySelector('.log-strip__unread-live');

  beforeEach(() => {
    vi.useFakeTimers();
    resetUiSignals();
    host = document.createElement('div');
    document.body.appendChild(host);
    fold = (log) => {
      act(() => { render(h(LogContainer, { ui: makeUi(log) }), host); });
      act(() => { activeMapToolSignal.value = 'wall'; });
    };
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    vi.useRealTimers();
    resetUiSignals();
  });

  it('shows plain "Show log" until something arrives', () => {
    fold([entry(1)]);
    expect(strip(host).textContent).toBe('Show log');
    expect(strip(host).hasAttribute('aria-label')).toBe(false);
  });

  it('counts entries that arrive while folded, not the ones already there', () => {
    const log = [entry(1), entry(0)];
    fold(log);
    act(() => logEntry(log, 2));
    expect(strip(host).querySelector('.log-strip__count').textContent).toBe('1 new');
    act(() => logEntry(log, 3));
    expect(strip(host).querySelector('.log-strip__count').textContent).toBe('2 new');
    expect(strip(host).getAttribute('aria-label')).toBe('Show log, 2 new');
  });

  it('starts over after the log is opened and folded again', () => {
    const log = [];
    fold(log);
    act(() => logEntry(log, 1));
    act(() => { strip(host).click(); });
    expect(strip(host)).toBeNull();
    act(() => { activeMapToolSignal.value = 'pointer'; });
    act(() => { activeMapToolSignal.value = 'light'; });
    expect(strip(host)).not.toBeNull();
    expect(strip(host).textContent).toBe('Show log');
  });

  it('tells a screen reader politely, once per burst', () => {
    const log = [];
    fold(log);
    expect(region().getAttribute('aria-live')).toBe('polite');
    expect(region().textContent).toBe('');
    act(() => logEntry(log, 1));
    act(() => { vi.advanceTimersByTime(400); });
    act(() => logEntry(log, 2));
    act(() => { vi.advanceTimersByTime(400); });
    act(() => logEntry(log, 3));
    expect(region().textContent).toBe('');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(region().textContent).toBe('3 new log entries');
  });

  it('says "entry" for one', () => {
    const log = [];
    fold(log);
    act(() => logEntry(log, 1));
    act(() => { vi.advanceTimersByTime(2000); });
    expect(region().textContent).toBe('1 new log entry');
  });
});

describe('collapsed strip styles', () => {
  const css = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8');
  const block = (selector) => {
    const start = css.indexOf(selector);
    expect(start, `${selector} rule not found`).toBeGreaterThan(-1);
    return css.slice(start, css.indexOf('}', start) + 1);
  };

  it('sizes the strip from a token, not a literal', () => {
    expect(css).toMatch(/--log-strip-height:\s*32px/);
    expect(block('.chronicle > .log-container[data-collapsed="true"]')).toContain('var(--log-strip-height)');
  });

  it('lets the chronicle shrink to the strip plus the composer', () => {
    expect(block('.chronicle:has(> .log-container[data-collapsed="true"])')).toMatch(/height:\s*auto/);
  });

  it('keeps a hairline and token colors on the strip button', () => {
    const rule = block('.log-strip {');
    expect(rule).toContain('var(--color-');
    expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(rule).not.toMatch(/box-shadow/);
  });
});
