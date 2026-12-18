// Handout and page ids are positional, so a paper left open would show
// the next room's handout-1 under the old room's name.
import { describe, it, expect } from 'vitest';
import { destroyUI } from '../ui/lifecycle-init.js';
import { openDocsSignal } from '../state/ui-signals.js';

describe('destroyUI and the open papers', () => {
  it('closes them', () => {
    openDocsSignal.value = [{ key: 'handout:handout-1', kind: 'handout', id: 'handout-1' }];
    destroyUI({
      state: { isGM: () => false },
      widgetManager: { userId: '@u:m', roomId: '!r:m' },
      _seenLogEventIds: new Set(),
    });
    expect(openDocsSignal.value).toEqual([]);
  });
});
