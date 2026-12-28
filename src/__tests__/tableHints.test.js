/** First-use hints of the Table look: what triggers each one and what it says. */
import { describe, it, expect } from 'vitest';
import { TABLE_HINT, tableHintsTriggered, tableHintSteps } from '../ui/table/guide/table-hints.js';
import { FIRST_USE_HINT, FIRST_USE_STEPS } from '../ui/first-use-hints.js';

const idle = { isGM: false, mapDown: false, ownToken: false, combatActive: false, fogOpen: false };
const gm = { ...idle, isGM: true };
const ALL = [...Object.values(TABLE_HINT), FIRST_USE_HINT.FOG];

describe('tableHintsTriggered', () => {
  it('has nothing while no map is down and nobody fights', () => {
    expect(tableHintsTriggered(idle)).toEqual([]);
    expect(tableHintsTriggered(gm)).toEqual([]);
  });

  it('tells a player about the map once their token is on it', () => {
    expect(tableHintsTriggered({ ...idle, mapDown: true })).toEqual([]);
    expect(tableHintsTriggered({ ...idle, mapDown: true, ownToken: true })).toEqual([TABLE_HINT.MAP]);
  });

  it('tells a GM about the map as soon as one is down', () => {
    expect(tableHintsTriggered({ ...gm, mapDown: true })).toEqual([TABLE_HINT.GM_MAP]);
  });

  it('keeps the map for after a fight and the fog controls', () => {
    const all = { mapDown: true, ownToken: true, combatActive: true };
    expect(tableHintsTriggered({ ...all, isGM: false, fogOpen: false })).toEqual([TABLE_HINT.FIGHT]);
    expect(tableHintsTriggered({ ...all, isGM: true, fogOpen: false })).toEqual([TABLE_HINT.GM_FIGHT]);
    expect(tableHintsTriggered({ ...all, isGM: true, fogOpen: true })).toEqual([FIRST_USE_HINT.FOG]);
  });
});

describe('tableHintSteps', () => {
  it('reuses the fog steps of Classic unchanged', () => {
    expect(tableHintSteps(FIRST_USE_HINT.FOG)).toBe(FIRST_USE_STEPS[FIRST_USE_HINT.FOG]);
  });

  it.each(ALL)('%s has one to three steps of at most two short sentences', (id) => {
    const steps = tableHintSteps(id);
    expect(steps.length).toBeGreaterThanOrEqual(1);
    expect(steps.length).toBeLessThanOrEqual(3);
    for (const { title, body } of [...steps, ...tableHintSteps(id, { phone: true })]) {
      expect(title.length).toBeGreaterThan(0);
      expect(body.match(/[.!?](\s|$)/g).length, body).toBeLessThanOrEqual(2);
      expect(body.length, body).toBeLessThanOrEqual(140);
      expect(body).not.toMatch(/the table|session|thread|homeserver|JSON/i);
    }
  });

  it('tells a phone to hold a name before dragging it, since a swipe slides the row', () => {
    const [order] = tableHintSteps(TABLE_HINT.GM_FIGHT, { phone: true });
    expect(order.body).toMatch(/hold/i);
    expect(tableHintSteps(TABLE_HINT.GM_FIGHT, { phone: false })[0].body).not.toMatch(/hold/i);
  });

  it('shows the turn order, then the turn button with its menu', () => {
    const anchors = (phone) => tableHintSteps(TABLE_HINT.GM_FIGHT, { phone }).map((s) => s.anchor);
    expect(anchors(false)).toEqual(['initiative', 'turn-marker']);
    expect(anchors(true)).toEqual(['initiative', 'turn-marker']);
  });
});
