// Pagehide persists local edits still waiting in the outbound coalesce window.
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as Y from 'yjs';
import { YjsMatrixTransport } from '../client/YjsMatrixTransport.js';

function makeTransport() {
  let onUpdate = null;
  const matrixClient = {
    status: 'connected',
    userId: '@me:hs',
    onStatusUpdate: () => () => {},
    sendEvent: vi.fn().mockResolvedValue({}),
  };
  const yjsManager = {
    onUpdate: (fn) => { onUpdate = fn; },
    doc: new Y.Doc(),
  };
  const transport = new YjsMatrixTransport(matrixClient, yjsManager, '!room:hs');
  return { transport, emit: (u) => onUpdate(u) };
}

function anUpdate() {
  const doc = new Y.Doc();
  doc.getMap('tokens').set('t1', { id: 't1' });
  return Y.encodeStateAsUpdate(doc);
}

describe('YjsMatrixTransport pagehide', () => {
  let transport;
  afterEach(() => {
    transport?.destroy();
    localStorage.clear();
  });

  it('persists edits still waiting in the coalesce window', () => {
    vi.useFakeTimers();
    const made = makeTransport();
    transport = made.transport;
    made.emit(anUpdate());

    window.dispatchEvent(new Event('pagehide'));

    const restored = transport._pending.restore();
    vi.useRealTimers();
    expect(restored).toBeInstanceOf(Uint8Array);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, restored);
    expect(doc.getMap('tokens').get('t1')).toEqual({ id: 't1' });
  });
});
