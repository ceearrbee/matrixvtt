/**
 * A GM who opens a room with no campaign used to get one small chip in
 * a row above the map. The room is plain chat until setup runs, so the
 * GM gets a card that says so and carries the one action that fixes it.
 *
 * "No campaign" needs a positive answer: local settings can be empty
 * because the snapshot failed to load, so the card waits for the server
 * to confirm that no snapshot exists.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/preact';
import { h } from 'preact';
import {
  needsCampaignSetup, roomHasCampaign, campaignStatusFor, CAMPAIGN_STATUS,
} from '../ui/next-steps.js';
import { SetupCard } from '../ui/SetupCard.jsx';
import { NextSteps } from '../ui/NextSteps.jsx';

const probe = vi.hoisted(() => ({ state: vi.fn() }));
vi.mock('../utils/room-snapshot-probe.js', () => ({
  probeRoomSnapshotState: (/** @type {any[]} */ ...args) => probe.state(...args),
}));
vi.mock('../ui/InvitePlayerModal.jsx', () => ({ showInvitePlayerModal: vi.fn() }));

function makeUi({ isGM = true, settings = new Map(), api = {} } = {}) {
  return /** @type {any} */ ({
    state: {
      isGM: () => isGM,
      yjs: { settingsMap: settings },
      maps: new Map(), tokens: new Map(), characters: new Map(),
      initiative: { active: false, order: [] },
      roomMembers: [{ userId: '@gm:hs' }],
    },
    widgetManager: { userId: '@gm:hs', roomId: '!r:hs', getApi: () => api },
    showFirstTimeSetup: vi.fn(),
  });
}

const settle = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => { cleanup(); probe.state.mockReset(); });

describe('needsCampaignSetup', () => {
  it.each([
    [true, CAMPAIGN_STATUS.NONE, true],
    [true, CAMPAIGN_STATUS.PRESENT, false],
    [true, CAMPAIGN_STATUS.PENDING, false],
    [false, CAMPAIGN_STATUS.NONE, false],
  ])('isGM=%s status=%s gives %s', (isGM, status, expected) => {
    expect(needsCampaignSetup({ isGM, status })).toBe(expected);
  });
});

describe('campaignStatusFor', () => {
  it('trusts local settings when there are any', () => {
    expect(campaignStatusFor({ local: true, snapshot: 'unknown' })).toBe(CAMPAIGN_STATUS.PRESENT);
  });

  it('says none only when the server confirms there is no snapshot', () => {
    expect(campaignStatusFor({ local: false, snapshot: 'absent' })).toBe(CAMPAIGN_STATUS.NONE);
  });

  it.each(['unknown', 'present'])('stays undecided when local settings are empty and the probe says %s', (snapshot) => {
    expect(campaignStatusFor({ local: false, snapshot })).toBe(CAMPAIGN_STATUS.PENDING);
  });
});

describe('roomHasCampaign', () => {
  it('treats a room with empty settings as having none locally', () => {
    expect(roomHasCampaign({ yjs: { settingsMap: new Map() } })).toBe(false);
  });

  it('treats a room with settings as a campaign', () => {
    expect(roomHasCampaign({ yjs: { settingsMap: new Map([['name', 'x']]) } })).toBe(true);
  });

  it('assumes a campaign when the settings map is not loaded yet', () => {
    expect(roomHasCampaign({})).toBe(true);
  });
});

describe('SetupCard', () => {
  it('tells a GM in a room the server confirms is empty what is missing and offers setup', async () => {
    probe.state.mockResolvedValue('absent');
    const ui = makeUi();
    const { container, findByRole } = render(h(SetupCard, { ui }));
    const button = await findByRole('button', { name: 'Set up a campaign' });
    expect(container.querySelector('h2').textContent).toBe('You run this room');
    expect(container.querySelector('p').textContent).toMatch(/plain chat/i);
    expect(button.className).toContain('btn-primary');
    fireEvent.click(button);
    expect(ui.showFirstTimeSetup).toHaveBeenCalledTimes(1);
  });

  it('does not show while the probe is still running', () => {
    probe.state.mockReturnValue(new Promise(() => {}));
    const { container } = render(h(SetupCard, { ui: makeUi() }));
    expect(container.firstChild).toBeNull();
  });

  it.each(['present', 'unknown'])('does not show when the probe says %s', async (state) => {
    probe.state.mockResolvedValue(state);
    const { container } = render(h(SetupCard, { ui: makeUi() }));
    await settle();
    expect(probe.state).toHaveBeenCalled();
    expect(container.firstChild).toBeNull();
  });

  it('asks again after an unknown answer and shows once the server confirms', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      probe.state.mockResolvedValueOnce('unknown').mockResolvedValue('absent');
      const { container } = render(h(SetupCard, { ui: makeUi() }));
      await vi.advanceTimersByTimeAsync(100);
      expect(probe.state).toHaveBeenCalledTimes(1);
      expect(container.firstChild).toBeNull();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(probe.state).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(100);
      expect(container.querySelector('.setup-card')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never probes for a player or a room that has local settings', async () => {
    render(h(SetupCard, { ui: makeUi({ isGM: false }) }));
    render(h(SetupCard, { ui: makeUi({ settings: new Map([['name', 'Lich']]) }) }));
    await settle();
    expect(probe.state).not.toHaveBeenCalled();
  });

  it('renders nothing for a player or once the room has a campaign', async () => {
    probe.state.mockResolvedValue('absent');
    const player = render(h(SetupCard, { ui: makeUi({ isGM: false }) }));
    const campaign = render(h(SetupCard, { ui: makeUi({ settings: new Map([['name', 'Lich']]) }) }));
    await settle();
    expect(player.container.firstChild).toBeNull();
    expect(campaign.container.firstChild).toBeNull();
  });

  it('leaves as soon as setup writes the settings', async () => {
    probe.state.mockResolvedValue('absent');
    const settings = new Map();
    const ui = makeUi({ settings });
    const { container, rerender } = render(h(SetupCard, { ui }));
    await waitFor(() => expect(container.querySelector('.setup-card')).not.toBeNull());
    settings.set('name', 'Lich');
    rerender(h(SetupCard, { ui, tick: 1 }));
    await waitFor(() => expect(container.firstChild).toBeNull());
  });
});

describe('the checklist row next to the card', () => {
  it('stays out of the way while the card is showing', async () => {
    probe.state.mockResolvedValue('absent');
    const { container } = render(h(NextSteps, { ui: makeUi() }));
    await settle();
    expect(container.querySelector('.next-steps')).toBeNull();
  });

  it('shows nothing, not a checklist, while an empty room is unconfirmed', async () => {
    probe.state.mockResolvedValue('unknown');
    const { container } = render(h(NextSteps, { ui: makeUi({ isGM: false }) }));
    await settle();
    expect(container.querySelector('.next-steps')).toBeNull();
  });

  it('tells a player in a confirmed empty room that chat still works', async () => {
    probe.state.mockResolvedValue('absent');
    const { container } = render(h(NextSteps, { ui: makeUi({ isGM: false }) }));
    await waitFor(() => expect(container.textContent).toMatch(/no campaign in this room yet/i));
  });

  it('does not call a loaded campaign plain chat when the snapshot probe failed', async () => {
    probe.state.mockResolvedValue('unknown');
    const { container } = render(h(NextSteps, { ui: makeUi({ isGM: false }) }));
    await settle();
    expect(container.textContent).not.toMatch(/no campaign in this room yet/i);
    expect(container.textContent).not.toMatch(/ask the gm/i);
  });
});
