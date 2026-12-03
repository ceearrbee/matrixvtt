import { describe, it, expect, vi } from 'vitest';
import * as Y from 'yjs';

vi.mock('yjs', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, mergeUpdates: vi.fn(real.mergeUpdates) };
});

const { YjsPendingBuffer } = await import('../state/yjs-pending-buffer.js');

function update(key) {
  const doc = new Y.Doc();
  doc.getMap('t').set(key, key);
  return Y.encodeStateAsUpdate(doc);
}

describe('YjsPendingBuffer merge cost', () => {
  it('merges a long offline backlog once instead of once per edit', () => {
    const buffer = new YjsPendingBuffer('!r:hs', { storage: null });
    for (let i = 0; i < 50; i++) buffer.add(update(`k${i}`));
    expect(Y.mergeUpdates).not.toHaveBeenCalled();

    const target = new Y.Doc();
    Y.applyUpdate(target, buffer.takeAll());

    expect(Y.mergeUpdates).toHaveBeenCalledTimes(1);
    expect(target.getMap('t').size).toBe(50);
    expect(buffer.isEmpty).toBe(true);
  });
});
