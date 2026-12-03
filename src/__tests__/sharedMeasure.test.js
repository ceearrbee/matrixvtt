// A measure drag is shared as a throttled timeline event; other viewers
// see the line for a few seconds and it is never stored in room state.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  shareMeasure, showRemoteMeasure, MEASURE_SEND_INTERVAL_MS, MEASURE_EPHEMERAL_INTERVAL_MS, MEASURE_SHOW_MS,
} from '../map/shared-measure.js';
import { handleTimelineEvent } from '../chat/timeline-intake.js';
import { EVENT_TYPES } from '../utils/constants.js';
import { buildCapabilities } from '../widget/capabilities.js';

const map = { id: 'm1', width_cells: 10, height_cells: 5, cell_px: 40 };

function mkMr() {
  return {
    state: { map, sendRoomEvent: vi.fn().mockResolvedValue('e') },
    _remoteMeasures: new Map(),
    render: vi.fn(),
  };
}

describe('shared measure', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('sends the line as map fractions, at most once per interval while dragging', () => {
    const mr = mkMr();
    shareMeasure(mr, { x: 0, y: 0 }, { x: 200, y: 100 });
    shareMeasure(mr, { x: 0, y: 0 }, { x: 210, y: 100 });
    expect(mr.state.sendRoomEvent).toHaveBeenCalledTimes(1);
    expect(mr.state.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.MEASURE, {
      map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 5000, y2_frac: 5000,
    });
    vi.advanceTimersByTime(MEASURE_SEND_INTERVAL_MS);
    shareMeasure(mr, { x: 0, y: 0 }, { x: 400, y: 200 });
    expect(mr.state.sendRoomEvent).toHaveBeenCalledTimes(2);
  });

  it('sends over to-device at most four times a second and leaves the timeline alone', async () => {
    const mr = mkMr();
    mr.state.canSendEphemeral = vi.fn(() => true);
    mr.state.sendEphemeral = vi.fn().mockResolvedValue(undefined);
    expect(MEASURE_EPHEMERAL_INTERVAL_MS).toBeGreaterThanOrEqual(250);
    for (let t = 0; t < 1000; t += 50) {
      vi.setSystemTime(Date.now() + 50);
      shareMeasure(mr, { x: 0, y: 0 }, { x: t, y: 100 });
    }
    await Promise.resolve();
    const sent = mr.state.sendEphemeral.mock.calls.length;
    expect(sent).toBeGreaterThanOrEqual(3);
    expect(sent).toBeLessThanOrEqual(4);
    expect(mr.state.sendEphemeral.mock.calls[0][0]).toBe(EVENT_TYPES.MEASURE);
    expect(mr.state.sendRoomEvent).not.toHaveBeenCalled();
  });

  it('keeps the slow interval when it has to use the timeline', () => {
    const mr = mkMr();
    mr.state.canSendEphemeral = () => false;
    shareMeasure(mr, { x: 0, y: 0 }, { x: 200, y: 100 });
    vi.advanceTimersByTime(MEASURE_EPHEMERAL_INTERVAL_MS);
    shareMeasure(mr, { x: 0, y: 0 }, { x: 210, y: 100 });
    expect(mr.state.sendRoomEvent).toHaveBeenCalledTimes(1);
  });

  it('always sends the final position when the drag ends', () => {
    const mr = mkMr();
    shareMeasure(mr, { x: 0, y: 0 }, { x: 200, y: 100 });
    shareMeasure(mr, { x: 0, y: 0 }, { x: 400, y: 200 }, { final: true });
    expect(mr.state.sendRoomEvent).toHaveBeenCalledTimes(2);
  });

  it('shows another user\'s line in map pixels, then drops it', () => {
    const mr = mkMr();
    showRemoteMeasure(mr, '@other:s', { map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 5000, y2_frac: 5000 });
    expect(mr._remoteMeasures.get('@other:s')).toEqual({ start: { x: 0, y: 0 }, end: { x: 200, y: 100 } });
    vi.advanceTimersByTime(MEASURE_SHOW_MS);
    expect(mr._remoteMeasures.size).toBe(0);
    expect(mr.render).toHaveBeenCalledTimes(2);
  });

  it('ignores malformed content and lines on another map', () => {
    const mr = mkMr();
    showRemoteMeasure(mr, '@other:s', { map_id: 'm1', x1_frac: 'a' });
    showRemoteMeasure(mr, '@other:s', { map_id: 'm2', x1_frac: 0, y1_frac: 0, x2_frac: 1, y2_frac: 1 });
    expect(mr._remoteMeasures.size).toBe(0);
  });

  it('routes incoming measure events to the map but skips its own echo', async () => {
    const mr = mkMr();
    const chat = { clientManager: { userId: '@me:s' }, state: { map, mapRenderer: mr } };
    const content = { map_id: 'm1', x1_frac: 0, y1_frac: 0, x2_frac: 5000, y2_frac: 5000 };
    await handleTimelineEvent(chat, { type: EVENT_TYPES.MEASURE, sender: '@me:s', content });
    expect(mr._remoteMeasures.size).toBe(0);
    await handleTimelineEvent(chat, { type: EVENT_TYPES.MEASURE, sender: '@other:s', content });
    expect(mr._remoteMeasures.has('@other:s')).toBe(true);
  });

  it('asks the widget host to send and receive measure events', () => {
    const caps = buildCapabilities();
    expect(caps).toContain(`org.matrix.msc2762.send.event:${EVENT_TYPES.MEASURE}`);
    expect(caps).toContain(`org.matrix.msc2762.receive.event:${EVENT_TYPES.MEASURE}`);
  });
});
