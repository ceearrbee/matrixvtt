/**
 * Dismissing the checklist used to be stored forever in localStorage, so
 * a GM who hid it once never got it back. The dismissal now lasts one
 * page session, and Help plus the command palette bring it back sooner.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/preact';
import { h } from 'preact';
import { NextSteps } from '../ui/NextSteps.jsx';
import {
  dismissNextSteps, showNextStepsAgain, isNextStepsDismissed,
} from '../ui/next-steps-session.js';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal,
} from '../state/signals.js';
import { lookSignal } from '../state/ui-signals.js';
import { LOOKS } from '../utils/ui-constants.js';

vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));
vi.mock('../utils/room-snapshot-probe.js', () => ({ probeRoomSnapshotState: async () => 'absent' }));

const ASK = 'Could you set up a campaign in this room so we can play?';

function makeUi({ userId = '@gm:hs', isGM = true, settings = null, roomId = '!r:hs' } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      maps: new Map(), tokens: new Map(), characters: new Map(),
      initiative: { active: false, round: 0, current_index: 0, order: [] },
      roomMembers: [{ userId }],
      sendRoomEvent: vi.fn(async () => ({ event_id: '$sent' })),
      ...(settings ? { yjs: { settingsMap: settings } } : {}),
    },
    widgetManager: { userId, roomId, getApi: () => ({}) },
    sendChatMessage: vi.fn(async () => true),
    _log: vi.fn(),
    openMapsPanel: vi.fn(),
  });
}

beforeEach(() => {
  localStorage.clear();
  for (const id of ['@gm:hs', '@bo:hs']) showNextStepsAgain(id);
  mapsSignal.value = new Map();
  tokensSignal.value = new Map();
  charactersSignal.value = new Map();
  initiativeSignal.value = { active: false, round: 0, current_index: 0, order: [] };
  roomMembersSignal.value = [{ userId: '@gm:hs' }];
});
afterEach(cleanup);

describe('next-steps dismissal lasts one session', () => {
  it('writes nothing to localStorage, so a reload brings the row back', () => {
    const { container } = render(h(NextSteps, { ui: makeUi() }));
    fireEvent.click(container.querySelector('.next-steps__dismiss'));
    expect(container.querySelector('.next-steps')).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(isNextStepsDismissed('@gm:hs')).toBe(true);
  });

  it('stays hidden when the row remounts in the same session', () => {
    dismissNextSteps('@gm:hs');
    const { container } = render(h(NextSteps, { ui: makeUi() }));
    expect(container.querySelector('.next-steps')).toBeNull();
  });

  it('comes back as soon as the dismissal is cleared', async () => {
    dismissNextSteps('@gm:hs');
    const { container } = render(h(NextSteps, { ui: makeUi() }));
    expect(container.querySelector('.next-steps')).toBeNull();
    showNextStepsAgain('@gm:hs');
    await waitFor(() => expect(container.querySelector('.next-steps')).not.toBeNull());
  });

  it('leaves a second account its own row', () => {
    dismissNextSteps('@gm:hs');
    const { container } = render(h(NextSteps, { ui: makeUi({ userId: '@bo:hs' }) }));
    expect(container.querySelector('.next-steps')).not.toBeNull();
  });
});

describe('Show next steps entries', () => {
  const find = (items, key) => items.find((i) => i.key === key);
  // Classic is the look with a checklist to bring back.
  beforeEach(() => { lookSignal.value = LOOKS.CLASSIC; });
  afterEach(() => { lookSignal.value = LOOKS.TABLE; });

  it('is left out in the Table look, which shows no checklist', () => {
    lookSignal.value = LOOKS.TABLE;
    dismissNextSteps('@gm:hs');
    expect(find(buildGlobalMenuItems(makeUi(), { isGM: true, canLeave: false }), 'next-steps')).toBeUndefined();
    expect(buildPaletteCommands(makeUi(), { isGM: true, combatActive: false }).find((c) => c.id === 'next-steps')).toBeUndefined();
  });

  it('appears in the Help group of the global menu only while hidden', () => {
    const ui = makeUi();
    expect(find(buildGlobalMenuItems(ui, { isGM: true, canLeave: false }), 'next-steps')).toBeUndefined();
    dismissNextSteps('@gm:hs');
    const item = find(buildGlobalMenuItems(ui, { isGM: true, canLeave: false }), 'next-steps');
    expect(item.group).toBe('Help');
    expect(item.label).toBe('Show next steps');
    item.action();
    expect(isNextStepsDismissed('@gm:hs')).toBe(false);
  });

  it('appears in the command palette only while hidden, for a player too', () => {
    const ui = makeUi({ userId: '@bo:hs', isGM: false });
    const ctx = { isGM: false, combatActive: false };
    expect(buildPaletteCommands(ui, ctx).find((c) => c.id === 'next-steps')).toBeUndefined();
    dismissNextSteps('@bo:hs');
    const cmd = buildPaletteCommands(ui, ctx).find((c) => c.id === 'next-steps');
    expect(cmd.label).toBe('Show next steps');
    cmd.run();
    expect(isNextStepsDismissed('@bo:hs')).toBe(false);
  });
});

describe('Ask the GM', () => {
  // The asked flag lives for the page session, so each test uses its own room.
  const playerUi = (roomId) => makeUi({ userId: '@bo:hs', isGM: false, settings: new Map(), roomId });
  const sent = (ui) => ui.state.sendRoomEvent;

  it('posts a plain m.text message from a player in a room with no campaign', async () => {
    const ui = playerUi('!post:hs');
    const { findByRole } = render(h(NextSteps, { ui }));
    fireEvent.click(await findByRole('button', { name: 'Ask the GM' }));
    await waitFor(() => expect(sent(ui)).toHaveBeenCalledWith('m.room.message', { msgtype: 'm.text', body: ASK }));
    expect(ui.sendChatMessage).not.toHaveBeenCalled();
  });

  it('disables the button after one send, and stays disabled on remount', async () => {
    const ui = playerUi('!once:hs');
    const first = render(h(NextSteps, { ui }));
    const button = await first.findByRole('button', { name: /ask(ed)? the gm/i });
    fireEvent.click(button);
    await waitFor(() => expect(button.disabled).toBe(true));
    fireEvent.click(button);
    expect(sent(ui)).toHaveBeenCalledTimes(1);
    first.unmount();

    const second = render(h(NextSteps, { ui }));
    const again = await second.findByRole('button', { name: /ask(ed)? the gm/i });
    expect(again.disabled).toBe(true);
  });

  it('lets the player try again when the send fails', async () => {
    expectConsoleError('[ErrorNotification] [network] Chat send failed: offline');
    expectConsoleError('[ErrorNotification] Original error: Error: offline');
    const ui = playerUi('!fail:hs');
    sent(ui).mockRejectedValue(new Error('offline'));
    const { findByRole } = render(h(NextSteps, { ui }));
    const button = await findByRole('button', { name: 'Ask the GM' });
    fireEvent.click(button);
    await waitFor(() => expect(sent(ui)).toHaveBeenCalled());
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it('is not offered to a GM or in a room that has a campaign', async () => {
    const gm = render(h(NextSteps, { ui: makeUi({ settings: new Map() }) }));
    const withCampaign = render(h(NextSteps, {
      ui: makeUi({ userId: '@bo:hs', isGM: false, settings: new Map([['name', 'x']]) }),
    }));
    await new Promise((r) => setTimeout(r, 0));
    expect(gm.queryByRole('button', { name: /ask the gm/i })).toBeNull();
    expect(withCampaign.queryByRole('button', { name: /ask the gm/i })).toBeNull();
  });
});
