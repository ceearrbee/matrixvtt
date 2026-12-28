/**
 * Item 6F: Plain-language copy for permissions, room ID placement in Settings,
 * ruleset labels in room preview, entity diagnostics, and deduplicated Error prefixes.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from '@testing-library/preact';
import { showWaitingForGM } from '../ui/WelcomeModals.jsx';
import { openSettingsModal } from '../ui/Settings.jsx';
import { showRoomPreview } from '../standalone/discovery/room-preview.js';
import { describeNetworkError } from '../utils/errorHandling.js';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { withFacade } from './helpers/withFacade.js';

afterEach(() => {
  closeAllOpenModals();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Item 6F: plain copy and diagnostics formatting', () => {
  it('WaitingForGM replaces power level / roomId jargon with plain permission copy', () => {
    const ui = /** @type {any} */ ({ widgetManager: { isAppClient: false }, showFirstTimeSetup: vi.fn() });
    act(() => {
      showWaitingForGM(ui, true, { userId: '@ana:hs', roomId: '!abc:hs', level: 0 });
    });
    const text = document.body.textContent || '';
    expect(text).toContain('@ana:hs');
    expect(text).not.toMatch(/power level/i);
    expect(text).not.toContain('!abc:hs');
    expect(text).toMatch(/player permission|GM/i);
  });

  it('Settings places #settings-room-id inside the collapsed Diagnostics <details>', () => {
    const state = withFacade({
      isGM: () => false,
      settings: { name: 'Campaign', system: 'dnd5e', grid_px: 40, gm_user_ids: [] },
      constructor: { getGameSystemPresets: () => ({ dnd5e: { meta: { name: 'D&D 5e' } } }) },
      roomMembers: [],
      characters: new Map(),
      npcs: new Map(),
    });
    const ui = /** @type {any} */ ({
      state,
      widgetManager: { userId: '@p:hs', roomId: '!room123:hs' },
      chat: { announcements: {} },
    });
    act(() => {
      openSettingsModal(ui, { saveSettings: vi.fn() }, { initialSection: 'about' });
    });
    const diagDetails = document.querySelector('details.settings-diagnostics');
    expect(diagDetails).toBeTruthy();
    expect(/** @type {HTMLDetailsElement} */ (diagDetails).open).toBe(false);
    const roomIdEl = document.querySelector('#settings-room-id');
    expect(roomIdEl).toBeTruthy();
    expect(diagDetails.contains(roomIdEl)).toBe(true);
  });

  it('showRoomPreview displays human-readable ruleset meta.name instead of raw system slug', () => {
    act(() => {
      showRoomPreview({
        roomId: '!r:hs',
        name: 'Table',
        memberCount: 2,
        accessible: true,
        encrypted: false,
        joinRule: 'invite',
        vtt: { campaignName: 'Lost Mines', system: 'dnd5e', gmNames: [] },
        characters: [],
        npcs: [],
      });
    });
    const modal = document.querySelector('#room-preview-modal');
    expect(modal.textContent).toContain('5e SRD');
    expect(modal.textContent).not.toContain('dnd5e');
  });

  it('describeNetworkError keeps raw library text out of user copy', () => {
    expect(describeNetworkError(new Error('Error: Connection reset'))).toBe('Something went wrong. Try again.');
    expect(describeNetworkError({ message: 'Error: Error: Timed out' })).toBe('Something went wrong. Try again.');
    expect(describeNetworkError({ message: 'Bad gateway' })).toBe('Something went wrong. Try again.');
    expect(describeNetworkError({})).toBe('Something went wrong. Try again.');
  });

  it('describeNetworkError says who can fix a permission error and avoids server jargon', () => {
    expect(describeNetworkError({ errcode: 'M_FORBIDDEN' })).toBe('Only the GM can do this.');
    expect(describeNetworkError({ errcode: 'M_UNKNOWN' })).not.toMatch(/homeserver/i);
    expect(describeNetworkError({ errcode: 'M_LIMIT_EXCEEDED' })).not.toMatch(/homeserver/i);
  });
});

describe('Item 6F: readable entity diagnostics in save-flow and session-ops', () => {
  it('save-flow formats verification discrepancies without com.vtt.* or #id', async () => {
    vi.resetModules();
    vi.doMock('../ui/progress-modal.js', () => ({
      runWithProgress: async (phases) => { for (const p of phases) await p.run(() => {}, () => {}); },
      waitForQueueDrain: async () => {},
    }));
    vi.doMock('../ui/setup-tombstone.js', () => ({
      tombstoneStaleEvents: vi.fn().mockResolvedValue([]),
      _fetchStaleVttEvents: vi.fn().mockResolvedValue([{ type: 'com.vtt.token', id: 'tok-99' }]),
    }));
    vi.doMock('../ui/setup-persistence.js', () => ({
      saveInitialState: vi.fn().mockResolvedValue(undefined),
      verifyInitialSave: vi.fn().mockResolvedValue({
        verified: false,
        discrepancies: [{ type: 'com.vtt.token', id: 'tok-99', issue: 'tombstone did not land' }],
      }),
      countInitialSaveSteps: () => 0,
    }));
    const { runSetupFlow } = await import('../ui/setup/save-flow.js');
    const ui = /** @type {any} */ ({
      state: { setCleaningUp: vi.fn(), initBlankCampaign: vi.fn(), settings: {} },
    });
    let errMsg = '';
    try {
      await runSetupFlow(ui, { kind: 'blank' }, vi.fn());
    } catch (err) {
      errMsg = err.message;
    }
    expect(errMsg).toContain('token: tombstone did not land');
    expect(errMsg).not.toContain('#tok-99');
    expect(errMsg).not.toContain('com.vtt.');
  });

  it('session-ops formats delete failure summary without com.vtt.* or #id', async () => {
    vi.resetModules();
    const failMock = vi.fn();
    vi.doMock('../ui/progress-modal.js', () => ({
      openProgress: () => ({ update: vi.fn(), setTitle: vi.fn(), setTotal: vi.fn(), fail: failMock, close: vi.fn() }),
      waitForQueueDrain: async () => {},
    }));
    vi.doMock('../ui/first-time-setup.js', () => ({
      tombstoneStaleEvents: vi.fn().mockResolvedValue([
        { type: 'com.vtt.character', id: 'chr-42', err: new Error('forbidden') },
      ]),
    }));
    vi.doMock('../state/yjs-snapshot-publish.js', () => ({
      publishYjsSnapshot: vi.fn().mockResolvedValue(true),
    }));
    const { deleteSession } = await import('../ui/gm/session-ops.js');
    const ui = /** @type {any} */ ({
      state: {
        isGM: () => true,
        tokens: new Map(), characters: new Map([['chr-42', {}]]), npcs: new Map(),
        items: new Map(), spells: new Map(), handouts: new Map(), tables: new Map(), maps: new Map(),
        _clearAllState: vi.fn(),
      },
      widgetManager: { isAppClient: true, getRoomState: async () => null },
      _toast: vi.fn(),
    });
    await deleteSession(ui);
    const summary = failMock.mock.calls[0][0];
    expect(summary).toContain('character: forbidden');
    expect(summary).not.toContain('#chr-42');
    expect(summary).not.toContain('com.vtt.');
  });
});
