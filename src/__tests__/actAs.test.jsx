/**
 * A GM acts as any character or NPC in one step: its token is selected,
 * its sheet opens, and chat speaks as it until the GM stops. Nothing is
 * written to the room; it is the GM's own view.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, fireEvent, cleanup } from '@testing-library/preact';
import { actAs, stopActingAs, tokenForSheet } from '../ui/act-as.js';
import { ActAsButton } from '../ui/ActAsButton.jsx';
import { ChatCluster } from '../ui/composer/ChatCluster.jsx';
import { buildTokenBarActions } from '../ui/token-bar-actions.js';
import { speakAsSignal, chatModeSignal } from '../state/ui-signals.js';
import { activeMapIdSignal } from '../state/signals.js';

const HERE = { id: 'tok-here', name: 'Goblin Boss', map_id: 'm1', sheet_id: 'npc-1', type: 'npc' };
const AWAY = { id: 'tok-away', name: 'Goblin Boss', map_id: 'm2', sheet_id: 'npc-1', type: 'npc' };
const ELSEWHERE = { id: 'tok-else', name: 'Sentry', map_id: 'm2', sheet_id: 'npc-2', type: 'npc' };

function makeUi({ gm = true } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => gm,
      tokens: new Map([[AWAY.id, AWAY], [HERE.id, HERE], [ELSEWHERE.id, ELSEWHERE]]),
      characters: new Map(),
      settings: { systemConfig: { rolls: {} } },
      widgetManager: { roomId: '!r:s' },
    },
    widgetManager: { userId: '@gm:hs', isAppClient: true },
    mapRenderer: { setSelectedToken: vi.fn(), panToToken: vi.fn() },
    previewToken: vi.fn(),
    setSpeakAs: (v) => { speakAsSignal.value = v ?? ''; },
    sendChatMessage: vi.fn(),
  });
}

beforeEach(() => {
  speakAsSignal.value = '';
  chatModeSignal.value = 'say';
  activeMapIdSignal.value = 'm1';
});
afterEach(() => { cleanup(); });

describe('actAs', () => {
  it('selects, centres, opens the sheet and speaks as a token on this map', () => {
    const ui = makeUi();
    actAs(ui, HERE.id);
    expect(ui.mapRenderer.setSelectedToken).toHaveBeenCalledWith(HERE.id);
    expect(ui.mapRenderer.panToToken).toHaveBeenCalledWith(HERE.id);
    expect(ui.previewToken).toHaveBeenCalledWith(HERE.id);
    expect(speakAsSignal.value).toBe(HERE.id);
  });

  it('leaves the map alone for a token on another map', () => {
    const ui = makeUi();
    actAs(ui, ELSEWHERE.id);
    expect(ui.mapRenderer.setSelectedToken).not.toHaveBeenCalled();
    expect(ui.mapRenderer.panToToken).not.toHaveBeenCalled();
    expect(ui.previewToken).toHaveBeenCalledWith(ELSEWHERE.id);
    expect(speakAsSignal.value).toBe(ELSEWHERE.id);
  });

  it('does nothing for a player', () => {
    const ui = makeUi({ gm: false });
    actAs(ui, HERE.id);
    expect(speakAsSignal.value).toBe('');
    expect(ui.previewToken).not.toHaveBeenCalled();
  });

  it('stops by speaking as the GM again', () => {
    const ui = makeUi();
    actAs(ui, HERE.id);
    stopActingAs(ui);
    expect(speakAsSignal.value).toBe('');
  });
});

describe('tokenForSheet', () => {
  it('prefers the token on the map that is open', () => {
    expect(tokenForSheet(makeUi().state, 'npc-1')?.id).toBe(HERE.id);
  });

  it('falls back to a token on another map', () => {
    expect(tokenForSheet(makeUi().state, 'npc-2')?.id).toBe(ELSEWHERE.id);
  });

  it('finds nothing for a sheet with no token', () => {
    expect(tokenForSheet(makeUi().state, 'npc-9')).toBeNull();
  });
});

describe('ActAsButton on a sheet', () => {
  it('acts as the sheet token when the GM presses it', () => {
    const ui = makeUi();
    const { getByRole } = render(h(ActAsButton, { ui, sheetId: 'npc-1' }));
    const button = getByRole('button', { name: 'Act as Goblin Boss' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(speakAsSignal.value).toBe(HERE.id);
  });

  it('stops acting when pressed again', () => {
    const ui = makeUi();
    speakAsSignal.value = HERE.id;
    const { getByRole } = render(h(ActAsButton, { ui, sheetId: 'npc-1' }));
    const button = getByRole('button', { name: 'Act as Goblin Boss' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(speakAsSignal.value).toBe('');
  });

  it('is absent for a player and for a sheet with no token', () => {
    const a = render(h(ActAsButton, { ui: makeUi({ gm: false }), sheetId: 'npc-1' }));
    expect(a.container.querySelector('button')).toBeNull();
    const b = render(h(ActAsButton, { ui: makeUi(), sheetId: 'npc-9' }));
    expect(b.container.querySelector('button')).toBeNull();
  });
});

describe('the token bar', () => {
  it('gives the GM Act as, after Hide and before Remove', () => {
    const ids = buildTokenBarActions({ isGM: true, isOwner: false, token: HERE }).map((a) => a.id);
    expect(ids.slice(-3)).toEqual(['hide', 'act-as', 'remove']);
    expect(buildTokenBarActions({ isGM: true, isOwner: false, token: HERE }).find((a) => a.id === 'act-as').label).toBe('Act as');
  });

  it('runs actAs from the bar', () => {
    const ui = makeUi();
    const act = buildTokenBarActions({ isGM: true, isOwner: false, token: HERE }).find((a) => a.id === 'act-as');
    act.run(ui);
    expect(speakAsSignal.value).toBe(HERE.id);
  });

  it('gives a player no Act as', () => {
    const ids = buildTokenBarActions({ isGM: false, isOwner: true, token: HERE }).map((a) => a.id);
    expect(ids).not.toContain('act-as');
  });
});

describe('the composer while acting', () => {
  it('offers a way to stop speaking as the token', () => {
    const ui = makeUi();
    speakAsSignal.value = HERE.id;
    const { getByRole } = render(h(ChatCluster, { ui, isGM: true }));
    fireEvent.click(getByRole('button', { name: 'Stop speaking as Goblin Boss' }));
    expect(speakAsSignal.value).toBe('');
  });

  it('offers nothing to stop while speaking as yourself', () => {
    const { queryByRole } = render(h(ChatCluster, { ui: makeUi(), isGM: true }));
    expect(queryByRole('button', { name: /stop speaking as/i })).toBeNull();
  });
});
