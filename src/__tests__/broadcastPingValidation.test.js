/**
 * broadcastPing forwards a color to the room as part of an
 * m.room.message-shaped event. Validate the color against a strict hex
 * pattern so a stray caller (or future XSS sink that surfaces the value)
 * cannot push arbitrary strings into Matrix state.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MapRenderer } from '../map-renderer.js';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';

function makeMr(sendRoomEvent) {
  const mr = Object.create(MapRenderer.prototype);
  mr._pingsApi = { addPing: vi.fn() };
  mr.state = {
    map: { width_cells: 10, height_cells: 10, cell_px: 50 },
    sendRoomEvent,
  };
  return mr;
}

describe('broadcastPing color validation', () => {
  let send;
  beforeEach(() => { send = vi.fn().mockResolvedValue({}); });

  it('forwards a valid 6-digit hex color unchanged', () => {
    makeMr(send).broadcastPing(50, 50, '#aabbcc');
    expect(send.mock.calls[0][1].color).toBe('#aabbcc');
  });

  it('replaces a malformed color with the default', () => {
    makeMr(send).broadcastPing(50, 50, 'red; DROP TABLE');
    expect(send.mock.calls[0][1].color).toBe('#ff4444');
  });

  it('replaces an undefined color with the default', () => {
    makeMr(send).broadcastPing(50, 50, undefined);
    expect(send.mock.calls[0][1].color).toBe('#ff4444');
  });

  it('rejects 3-digit hex shorthand to keep the regex strict', () => {
    makeMr(send).broadcastPing(50, 50, '#abc');
    expect(send.mock.calls[0][1].color).toBe('#ff4444');
  });
});

describe('broadcastPing transport', () => {
  it('sends over to-device when the bridge can, without a timeline event', async () => {
    const sendRoomEvent = vi.fn().mockResolvedValue({});
    const mr = makeMr(sendRoomEvent);
    mr.state.canSendEphemeral = () => true;
    mr.state.sendEphemeral = vi.fn().mockResolvedValue(undefined);
    mr.broadcastPing(50, 50, '#aabbcc');
    await Promise.resolve();
    expect(mr.state.sendEphemeral).toHaveBeenCalledTimes(1);
    expect(mr.state.sendEphemeral.mock.calls[0][1]).toMatchObject({ x_frac: 1000, y_frac: 1000, color: '#aabbcc' });
    expect(sendRoomEvent).not.toHaveBeenCalled();
  });

  it('uses the timeline when to-device is unavailable', () => {
    const sendRoomEvent = vi.fn().mockResolvedValue({});
    const mr = makeMr(sendRoomEvent);
    mr.state.canSendEphemeral = () => false;
    mr.broadcastPing(50, 50, '#aabbcc');
    expect(sendRoomEvent).toHaveBeenCalledTimes(1);
  });
});

describe('broadcastPing map', () => {
  it('names the map the sender is looking at, also a map made after the first', async () => {
    const widgetManager = {
      userId: '@gm:m', isWidgetStub: true, widgetApi: null,
      isGM: () => true, roomId: '!r:m', sendStateEvent: vi.fn(async () => ({})),
    };
    const state = new StateManager(widgetManager, new SubscriptionManager());
    state.settings = { gm_user_ids: ['@gm:m'] };
    state.powerLevels = { users: { '@gm:m': 50 } };
    const config = { name: 'Map', width_cells: 10, height_cells: 10, cell_px: 50 };
    await state.createMap(config);
    const second = await state.createMap(config);
    const send = vi.fn().mockResolvedValue({});
    const mr = Object.create(MapRenderer.prototype);
    mr._pingsApi = { addPing: vi.fn() };
    mr.state = state;
    state.sendRoomEvent = send;
    mr.broadcastPing(50, 50, '#aabbcc');
    expect(send.mock.calls[0][1].map_id).toBe(second);
  });
});
