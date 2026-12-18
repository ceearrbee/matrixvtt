import { describe, it, expect } from 'vitest';
import {
  phoneDockActive, defaultPhonePane, swipeIntent, isChatShowing, SWIPE_MIN_PX,
} from '../ui/phone-dock.js';

describe('phoneDockActive', () => {
  it('is on for anyone on a phone', () => {
    expect(phoneDockActive({ isMobile: true })).toBe(true);
  });
  it('ignores the role, so a GM gets the same dock as a player', () => {
    expect(phoneDockActive({ isMobile: true, isGM: true })).toBe(true);
    expect(phoneDockActive({ isMobile: true, isGM: false })).toBe(true);
  });
  it('leaves desktop alone', () => {
    expect(phoneDockActive({ isMobile: false })).toBe(false);
  });
});

describe('defaultPhonePane', () => {
  it('opens on the map when a player has a map and has not picked a pane', () => {
    expect(defaultPhonePane({ dock: true, hasMap: true, chosen: false })).toBe('map');
  });
  it('waits for a map', () => {
    expect(defaultPhonePane({ dock: true, hasMap: false, chosen: false })).toBeNull();
  });
  it('never overrides a pane the user picked', () => {
    expect(defaultPhonePane({ dock: true, hasMap: true, chosen: true })).toBeNull();
  });
  it('does nothing without the dock', () => {
    expect(defaultPhonePane({ dock: false, hasMap: true, chosen: false })).toBeNull();
  });
});

describe('swipeIntent', () => {
  it('reads an upward drag as expand and a downward drag as collapse', () => {
    expect(swipeIntent(400, 400 - SWIPE_MIN_PX)).toBe('expand');
    expect(swipeIntent(400, 400 + SWIPE_MIN_PX)).toBe('collapse');
  });
  it('treats a short drag as a tap', () => {
    expect(swipeIntent(400, 400 - SWIPE_MIN_PX + 1)).toBeNull();
    expect(swipeIntent(400, 400 + SWIPE_MIN_PX - 1)).toBeNull();
    expect(swipeIntent(400, 400)).toBeNull();
  });
});

describe('isChatShowing', () => {
  const base = { isMobile: true };
  it('is true everywhere on desktop', () => {
    expect(isChatShowing({ isMobile: false, pane: 'map' })).toBe(true);
  });
  it('is true on the Chat pane', () => {
    expect(isChatShowing({ ...base, pane: 'chat' })).toBe(true);
  });
  it('counts the dock on the Map pane', () => {
    expect(isChatShowing({ ...base, pane: 'map' })).toBe(true);
  });
  it('is false while the notebook shows its Journal page', () => {
    expect(isChatShowing({ isMobile: false, pane: 'map', story: false })).toBe(false);
    expect(isChatShowing({ ...base, pane: 'chat', story: false })).toBe(false);
    expect(isChatShowing({ ...base, pane: 'chat', story: true })).toBe(true);
  });
  it('is false on the Panel and Journal panes', () => {
    expect(isChatShowing({ ...base, pane: 'panel' })).toBe(false);
    expect(isChatShowing({ ...base, pane: 'journal' })).toBe(false);
  });
});
