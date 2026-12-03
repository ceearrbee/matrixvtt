import { describe, it, expect, beforeEach } from 'vitest';
import { effect } from '@preact/signals';
import { tokensSignal, activeMapIdSignal } from '../state/signals.js';
import { activeMapHasTokensSignal } from '../state/token-selectors.js';

function countRuns(read) {
  let runs = 0;
  const dispose = effect(() => { read(); runs += 1; });
  return { runs: () => runs, dispose };
}

function moveAndHurtTwentyTimes() {
  for (let i = 0; i < 20; i += 1) {
    tokensSignal.value = new Map([['t1', { id: 't1', map_id: 'map-a', hp: 10 - i, col: i }]]);
  }
  tokensSignal.value = new Map([
    ['t1', { id: 't1', map_id: 'map-a' }],
    ['t2', { id: 't2', map_id: 'map-b' }],
  ]);
}

describe('activeMapHasTokensSignal', () => {
  beforeEach(() => {
    activeMapIdSignal.value = 'map-a';
    tokensSignal.value = new Map([['t1', { id: 't1', map_id: 'map-a', hp: 10 }]]);
  });

  it('is true when a token sits on the active map', () => {
    expect(activeMapHasTokensSignal.value).toBe(true);
  });

  it('is false when the active map has no tokens', () => {
    activeMapIdSignal.value = 'map-b';
    expect(activeMapHasTokensSignal.value).toBe(false);
  });

  it('a whole-map subscriber re-runs on every token change', () => {
    const counter = countRuns(() => tokensSignal.value);
    moveAndHurtTwentyTimes();
    expect(counter.runs()).toBe(22);
    counter.dispose();
  });

  it('does not wake subscribers when a token moves or loses HP', () => {
    const counter = countRuns(() => activeMapHasTokensSignal.value);
    moveAndHurtTwentyTimes();
    expect(counter.runs()).toBe(1);
    counter.dispose();
  });

  it('wakes subscribers when the last token leaves the active map', () => {
    const counter = countRuns(() => activeMapHasTokensSignal.value);
    tokensSignal.value = new Map();
    expect(counter.runs()).toBe(2);
    counter.dispose();
  });
});
