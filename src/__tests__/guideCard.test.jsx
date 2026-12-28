/**
 * GuideCard (the running beat) and ActiveGuide (which one is on, for this user).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, h } from 'preact';
import { act } from 'preact/test-utils';
import { guidesSignal, guideProgressSignal } from '../state/signals.js';

vi.mock('../ui/guides/guide-actions.js', () => ({
  rollCheck: vi.fn(),
  moveGuide: vi.fn(),
  stopGuide: vi.fn(),
  actingCharacter: (state) => state.character ?? null,
}));

const { rollCheck, moveGuide, stopGuide } = await import('../ui/guides/guide-actions.js');
const { GuideCard } = await import('../ui/guides/GuideCard.jsx');
const { ActiveGuide } = await import('../ui/guides/ActiveGuide.jsx');

const beat = (id, over = {}) => ({ id, title: `Beat ${id}`, text: 'Read **this** aloud.', unlocks: [], checks: [], choices: [], ...over });
const guide = (over = {}) => ({ id: 'g1', name: 'Intro', pace: 'self', disclosure: false, beats: [beat('b1'), beat('b2')], ...over });
const at = (beat_id, done = []) => ({ beat_id, done, active: true });

function makeUi({ isGM = false, character = { id: 'c1', attributes: { dx: 12 } } } = {}) {
  return { widgetManager: { userId: '@me:s' }, state: { isGM: () => isGM, character } };
}

describe('<GuideCard>', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    vi.clearAllMocks();
  });
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  const mount = async (props) => { await act(() => render(h(GuideCard, props), host)); };
  const click = async (el) => { await act(() => el.click()); };
  const button = (name) => [...host.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).trim() === name);

  it('shows the beat title and renders its text as markdown without live markup', async () => {
    const g = guide({ beats: [beat('b1', { text: 'Read **this** <img src=x onerror=alert(1)>' })] });
    await mount({ ui: makeUi(), guide: g, position: at('b1') });
    expect(host.textContent).toContain('Beat b1');
    expect(host.querySelector('strong')?.textContent).toBe('this');
    expect(host.querySelector('img')).toBeNull();
  });

  it('lets the GM stop the adventure from the card, and nobody else', async () => {
    const g = guide();
    await mount({ ui: makeUi(), guide: g, position: at('b1') });
    expect(button('Stop')).toBeUndefined();
    const ui = makeUi({ isGM: true });
    await mount({ ui, guide: g, position: at('b1') });
    await click(button('Stop'));
    expect(stopGuide).toHaveBeenCalledWith(ui, g);
  });

  it('shows GM notes to the GM only', async () => {
    const g = guide({ beats: [beat('b1', { gm_text: 'The cellar door is trapped.' })] });
    await mount({ ui: makeUi({ isGM: false }), guide: g, position: at('b1') });
    expect(host.textContent).not.toContain('trapped');
    await mount({ ui: makeUi({ isGM: true }), guide: g, position: at('b1') });
    expect(host.textContent).toContain('trapped');
  });

  describe('a check', () => {
    const withCheck = (over = {}) => guide({
      beats: [beat('b1', { checks: [{
        label: 'Dodge', field: 'attributes.dx', math: 'Dodge is DX.', modifiers: [{ label: 'dark', value: -2 }], bands: [], ...over,
      }] })],
    });

    it('shows the target and rolls once', async () => {
      rollCheck.mockResolvedValue({ total: 9, target: 10, margin: 1, text: 'You duck.' });
      await mount({ ui: makeUi(), guide: withCheck(), position: at('b1') });
      expect(host.textContent).toContain('target 10');
      await click(button('Roll Dodge'));
      expect(rollCheck).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[role="status"]').textContent).toContain('Rolled 9 against 10');
      expect(host.querySelector('[role="status"]').textContent).toContain('You duck.');
      expect(button('Roll Dodge').disabled).toBe(true);
    });

    it('rolls once when pressed again before the first roll settles', async () => {
      let settle;
      rollCheck.mockReturnValue(new Promise((resolve) => { settle = resolve; }));
      await mount({ ui: makeUi(), guide: withCheck(), position: at('b1') });
      await click(button('Roll Dodge'));
      await click(button('Roll Dodge'));
      expect(rollCheck).toHaveBeenCalledTimes(1);
      await act(() => settle({ total: 9, target: 10, margin: 1, text: 'You duck.' }));
    });

    it('hides the math until asked, then lists the note, each modifier and the target', async () => {
      await mount({ ui: makeUi(), guide: withCheck(), position: at('b1') });
      const toggle = button('Show the math');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(host.textContent).not.toContain('Dodge is DX.');
      await click(toggle);
      expect(button('Hide the math').getAttribute('aria-expanded')).toBe('true');
      expect(host.textContent).toContain('Dodge is DX.');
      expect(host.textContent).toContain('dark -2');
      expect(host.textContent).toContain('Target 10');
    });

    it('cannot roll a field check without that number on the sheet, and says why', async () => {
      await mount({ ui: makeUi({ character: null }), guide: withCheck(), position: at('b1') });
      expect(button('Roll Dodge').disabled).toBe(true);
      expect(host.textContent).toContain('attributes.dx');
    });
  });

  describe('a choice', () => {
    const withChoices = () => guide({
      beats: [beat('b1', { choices: [{ label: 'Wait', feedback: 'You wait.' }, { label: 'Run', feedback: 'You run.', goto_beat_id: 'b2' }] }), beat('b2')],
    });

    it('shows its feedback, and Continue then follows its goto beat', async () => {
      await mount({ ui: makeUi(), guide: withChoices(), position: at('b1') });
      await click(button('Run'));
      expect(host.textContent).toContain('You run.');
      await click(button('Continue'));
      expect(moveGuide).toHaveBeenCalledWith(expect.anything(), expect.anything(), at('b1'), 'b2');
    });

    it('Continue without a choice has no goto', async () => {
      await mount({ ui: makeUi(), guide: withChoices(), position: at('b1') });
      await click(button('Continue'));
      expect(moveGuide).toHaveBeenCalledWith(expect.anything(), expect.anything(), at('b1'), undefined);
    });
  });

  describe('who can move on', () => {
    it('lets every user continue a self-paced guide', async () => {
      await mount({ ui: makeUi({ isGM: false }), guide: guide({ pace: 'self' }), position: at('b1') });
      expect(button('Continue')).toBeTruthy();
    });

    it('lets only the GM continue a gm-paced guide, and tells a player to wait', async () => {
      await mount({ ui: makeUi({ isGM: false }), guide: guide({ pace: 'gm' }), position: at('b1') });
      expect(button('Continue')).toBeUndefined();
      expect(host.textContent).toContain('Waiting for the GM');
      await mount({ ui: makeUi({ isGM: true }), guide: guide({ pace: 'gm' }), position: at('b1') });
      expect(button('Continue')).toBeTruthy();
    });

    it('keeps rolls and choices from a player of a gm-paced guide', async () => {
      const g = guide({ pace: 'gm', beats: [beat('b1', { checks: [{ label: 'Dodge', target: 10, modifiers: [], bands: [] }], choices: [{ label: 'Wait', feedback: 'x' }] })] });
      await mount({ ui: makeUi({ isGM: false }), guide: g, position: at('b1') });
      expect(button('Roll Dodge')).toBeUndefined();
      expect(button('Wait')).toBeUndefined();
      expect(host.textContent).toContain('Dodge');
    });
  });

  it('offers Finish on the last beat', async () => {
    await mount({ ui: makeUi(), guide: guide(), position: at('b2', ['b1']) });
    expect(button('Finish')).toBeTruthy();
    expect(button('Continue')).toBeUndefined();
  });

  it('folds to one button on Escape and opens again', async () => {
    await mount({ ui: makeUi(), guide: guide(), position: at('b1') });
    await act(() => { host.querySelector('.guide-card').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(host.querySelector('.guide-card')).toBeNull();
    await click(button('Adventure: Intro'));
    expect(host.querySelector('.guide-card')).not.toBeNull();
  });
});

describe('<ActiveGuide>', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    guidesSignal.value = new Map();
    guideProgressSignal.value = new Map();
  });

  const mount = async (ui) => { await act(() => render(h(ActiveGuide, { ui }), host)); };

  it('shows nothing while no guide is on', async () => {
    guidesSignal.value = new Map([['g1', guide()]]);
    await mount(makeUi());
    expect(host.querySelector('.guide-card')).toBeNull();
  });

  it('shows the beat of the guide that is on, at this user\'s place', async () => {
    guidesSignal.value = new Map([['g1', guide()]]);
    guideProgressSignal.value = new Map([['g1', at('b1')], ['g1:@me:s', at('b2', ['b1'])]]);
    await mount(makeUi());
    expect(host.textContent).toContain('Beat b2');
  });

  it('shows nothing for a guide that fails validation', async () => {
    guidesSignal.value = new Map([['g1', guide({ pace: 'warp' })]]);
    guideProgressSignal.value = new Map([['g1', at('b1')]]);
    await mount(makeUi());
    expect(host.querySelector('.guide-card')).toBeNull();
  });
});
