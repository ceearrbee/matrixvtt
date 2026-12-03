/**
 * A transient power-level read failure right after room creation must not
 * be remembered as "not a GM": the failure is not cached, it reaches the
 * setup boundary as an error, and the next check reads again.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ClientManager } from '../client/ClientManager.js';
import { canEditRoomState } from '../widget/room-adapter.js';
import { VTT_EVENTS } from '../utils/constants.js';

vi.mock('../ui/WelcomeModals.jsx', () => ({ showWaitingForGM: vi.fn() }));
vi.mock('../ui/SetupWizard.jsx', () => ({ renderSetupWizard: vi.fn() }));

const { showFirstTimeSetup } = await import('../ui/first-time-setup.js');
const { showWaitingForGM } = await import('../ui/WelcomeModals.jsx');

const gmPowerLevels = { users: { '@gm:x': 100 }, users_default: 0 };

function failOnce(value) {
  let calls = 0;
  return vi.fn(async () => {
    calls += 1;
    if (calls === 1) throw new Error('network');
    return value;
  });
}

function makeClientManager() {
  const cm = new ClientManager();
  cm.userId = '@gm:x';
  cm.roomId = '!r:x';
  const roomState = failOnce([{ type: 'm.room.power_levels', content: gmPowerLevels }]);
  cm._client = { sdk: { getRoom: () => null, roomState } };
  return cm;
}

afterEach(() => { vi.clearAllMocks(); });

describe('standalone canEditRoomState after a failed read', () => {
  it('rejects instead of answering false, then reads again', async () => {
    const cm = makeClientManager();
    await expect(cm.canEditRoomState()).rejects.toBeTruthy();
    expect(await cm.canEditRoomState()).toBe(true);
  });
});

describe('widget canEditRoomState after a failed read', () => {
  it('rejects instead of answering false, then reads again', async () => {
    const wm = {
      userId: '@gm:x',
      roomId: 'not-explicit',
      widgetApi: { receiveStateEvents: failOnce([{ content: gmPowerLevels }]) },
    };
    await expect(canEditRoomState(wm)).rejects.toBeTruthy();
    expect(await canEditRoomState(wm)).toBe(true);
  });
});

describe('first-time setup when the power-level read fails', () => {
  it('surfaces the error and leaves Retry able to read again', async () => {
    expectConsoleError('[ErrorNotification] [network] Failed to get power level: network');
    expectConsoleError('[ErrorNotification] Original error: Error: network');
    const errors = [];
    const onError = (e) => errors.push(e.detail);
    window.addEventListener(VTT_EVENTS.ERROR, onError);
    const ui = { widgetManager: makeClientManager() };

    await showFirstTimeSetup(ui);
    window.removeEventListener(VTT_EVENTS.ERROR, onError);

    expect(errors).toHaveLength(1);
    expect(showWaitingForGM).toHaveBeenCalledTimes(1);
    expect(await ui.widgetManager.canEditRoomState()).toBe(true);
  });
});
