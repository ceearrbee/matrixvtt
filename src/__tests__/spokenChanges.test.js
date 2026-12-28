/** What the live region says about chat, conditions, clocks, undo and Heal all. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as Y from 'yjs';
import { spokenChat } from '../ui/spoken-chat.js';
import { watchChanges } from '../ui/notify/announce-changes.js';

const targets = { titleToId: new Map(), refs: { items: new Map([['i1', { name: 'Rope' }]]) }, tables: null };

describe('spokenChat', () => {
  it('says that a whisper is private', () => {
    expect(spokenChat({ name: 'Mara', body: 'psst', isPrivate: true })).toBe('Privately, Mara: psst');
  });
  it('says a name once', () => {
    expect(spokenChat({ name: 'Orc War Boss', body: 'Orc War Boss: Halt!' })).toBe('Orc War Boss: Halt!');
    expect(spokenChat({ name: 'Mara', body: 'Mara opens the door' })).toBe('Mara opens the door');
  });
  it('reads links without brackets and an id as its name', () => {
    expect(spokenChat({ name: 'GM', body: 'See **[[Notice on the gate]]** and [[item:i1]]', targets })).toBe('GM: See Notice on the gate and Rope');
  });
});

describe('watchChanges', () => {
  let doc; let ui; let stop; let isGM;
  beforeEach(() => {
    vi.useFakeTimers();
    doc = new Y.Doc();
    isGM = false;
    const tokensMap = doc.getMap('tokens');
    const clocksMap = doc.getMap('clocks');
    tokensMap.set('t1', { id: 't1', name: 'War Boss', map_id: 'm1', conditions: [] });
    clocksMap.set('c1', { id: 'c1', name: 'Alarm', filled: 1, segments: 6, gm_only: false });
    ui = {
      _announce: vi.fn(),
      state: {
        loaded: true, map: { id: 'm1' }, yjs: { tokensMap, clocksMap }, isGM: () => isGM,
        isTokenVisibleToPlayer: (t) => !t.hidden,
        settings: { systemConfig: { conditions: [{ key: 'prone', label: 'Prone' }] } },
      },
    };
    stop = watchChanges(ui);
  });
  afterEach(() => { stop(); vi.useRealTimers(); });
  const set = (map, id, patch) => { const m = ui.state.yjs[map]; m.set(id, { ...m.get(id), ...patch }); vi.runAllTimers(); };

  it('names a condition that comes and one that goes', () => {
    set('tokensMap', 't1', { conditions: ['prone'] });
    expect(ui._announce).toHaveBeenLastCalledWith('War Boss: Prone.');
    set('tokensMap', 't1', { conditions: [] });
    expect(ui._announce).toHaveBeenLastCalledWith('War Boss: no longer Prone.');
  });
  it('is silent about a token the viewer cannot see, and about a move', () => {
    set('tokensMap', 't1', { col: 3 });
    set('tokensMap', 't1', { hidden: true, conditions: ['prone'] });
    expect(ui._announce).not.toHaveBeenCalled();
  });
  it('reads a clock out, and a hidden one to the GM alone', () => {
    set('clocksMap', 'c1', { filled: 2 });
    expect(ui._announce).toHaveBeenLastCalledWith('Alarm: 2 of 6.');
    ui._announce.mockClear();
    set('clocksMap', 'c1', { filled: 3, gm_only: true });
    expect(ui._announce).not.toHaveBeenCalled();
    isGM = true;
    set('clocksMap', 'c1', { filled: 4 });
    expect(ui._announce).toHaveBeenLastCalledWith('Alarm: 4 of 6.');
  });
});
