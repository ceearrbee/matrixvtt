// A room without a campaign gets no MatrixVTT events, only chat.
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as Y from 'yjs';
import { sendStateEvent, sendRoomEvent } from '../state/queue.js';
import { YjsMatrixTransport } from '../client/YjsMatrixTransport.js';
import { EVENT_TYPES, YJS_EVENT_TYPES } from '../utils/constants.js';

function makeSm() {
  const doc = new Y.Doc();
  return {
    yjs: { doc, settingsMap: doc.getMap('settings') },
    widgetManager: {
      userId: '@gm:x',
      sendStateEvent: vi.fn().mockResolvedValue({ event_id: '$s' }),
      sendRoomEvent: vi.fn().mockResolvedValue({ event_id: '$r' }),
    },
    lastSentState: new Map(),
    _retryQueue: new Map(),
  };
}

describe('send queue in a room without a campaign', () => {
  it('drops VTT room and state events', async () => {
    const sm = makeSm();
    await sendRoomEvent(sm, EVENT_TYPES.PING, { x_frac: 1 });
    await sendStateEvent(sm, EVENT_TYPES.SETTINGS, '', {});
    expect(sm.widgetManager.sendRoomEvent).not.toHaveBeenCalled();
    expect(sm.widgetManager.sendStateEvent).not.toHaveBeenCalled();
  });

  it('still sends chat messages', async () => {
    const sm = makeSm();
    await sendRoomEvent(sm, EVENT_TYPES.ROOM_MESSAGE, { msgtype: 'm.text', body: 'hi' });
    expect(sm.widgetManager.sendRoomEvent).toHaveBeenCalledOnce();
  });

  it('sends VTT events once the campaign settings exist', async () => {
    const sm = makeSm();
    sm.yjs.settingsMap.set('', { game_system: 'dnd5e' });
    await sendRoomEvent(sm, EVENT_TYPES.PING, { x_frac: 1 });
    expect(sm.widgetManager.sendRoomEvent).toHaveBeenCalledWith(EVENT_TYPES.PING, { x_frac: 1 });
  });
});

function makeTransport() {
  const doc = new Y.Doc();
  const matrixClient = {
    status: 'connected',
    userId: '@me:hs',
    onStatusUpdate: () => () => {},
    sendVTTEvent: vi.fn().mockResolvedValue({}),
  };
  const yjsManager = {
    doc,
    settingsMap: doc.getMap('settings'),
    onUpdate: (fn) => doc.on('update', (u, origin) => { if (origin !== 'remote') fn(u); }),
    getStateVector: () => Y.encodeStateVector(doc),
    compareStateVector: () => {},
    handleMatrixUpdate: () => {},
  };
  const transport = new YjsMatrixTransport(matrixClient, yjsManager, '!room:hs');
  const sentTypes = () => matrixClient.sendVTTEvent.mock.calls.map((c) => c[1]);
  return { transport, doc, sentTypes };
}

describe('Yjs transport in a room without a campaign', () => {
  let transport;
  afterEach(() => {
    transport?.destroy();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('sends no updates or sync vectors for local edits', async () => {
    vi.useFakeTimers();
    const made = makeTransport();
    transport = made.transport;
    made.doc.getMap('tokens').set('t1', { id: 't1' });
    await vi.advanceTimersByTimeAsync(70000);
    expect(made.sentTypes()).toEqual([]);
  });

  it('sends updates and sync vectors once settings exist', async () => {
    vi.useFakeTimers();
    const made = makeTransport();
    transport = made.transport;
    made.doc.getMap('settings').set('', { game_system: 'dnd5e' });
    await vi.advanceTimersByTimeAsync(70000);
    expect(made.sentTypes()).toContain(YJS_EVENT_TYPES.UPDATE);
    expect(made.sentTypes()).toContain(YJS_EVENT_TYPES.SYNC_VECTOR);
  });

  it('answers a peer that already speaks Yjs in the room', async () => {
    vi.useFakeTimers();
    const made = makeTransport();
    transport = made.transport;
    made.doc.getMap('tokens').set('t1', { id: 't1' });
    transport.handleIncomingEvent({
      type: YJS_EVENT_TYPES.SYNC_VECTOR, sender: '@peer:hs',
      content: { vector: '' },
    });
    await vi.advanceTimersByTimeAsync(70000);
    expect(made.sentTypes()).toContain(YJS_EVENT_TYPES.SYNC_VECTOR);
  });
});
