// "Take the tour" is always in the Help group of the menu and in the
// command palette, for a GM and for a player.
import { describe, it, expect, beforeEach } from 'vitest';
import { buildGlobalMenuItems } from '../ui/global-menu-items.js';
import { buildPaletteCommands } from '../ui/palette-commands.js';
import { dismissNextSteps, showNextStepsAgain } from '../ui/next-steps-session.js';
import { tourStepsSignal } from '../ui/tour/tour-state.js';
import { GM_TOUR, PLAYER_TOUR } from '../ui/tour/tour-steps.js';

const ui = /** @type {any} */ ({
  openSettings() {}, openMapsPanel() {},
  widgetManager: { userId: '@tour:hs' },
});

beforeEach(() => {
  tourStepsSignal.value = null;
  showNextStepsAgain('@tour:hs');
});

describe('Take the tour in the global menu', () => {
  it.each([[true, GM_TOUR], [false, PLAYER_TOUR]])('is a Help item that starts the tour (GM: %s)', (isGM, steps) => {
    const item = buildGlobalMenuItems(ui, { isGM, canLeave: false }).find((i) => i.key === 'take-tour');
    expect(item.group).toBe('Help');
    expect(item.label).toBe('Take the tour');
    item.action();
    expect(tourStepsSignal.value).toBe(steps);
  });

  it('keeps Help at 5 items or fewer when every optional item shows', () => {
    dismissNextSteps('@tour:hs');
    const help = buildGlobalMenuItems(ui, { isGM: true, canLeave: true }).filter((i) => i.group === 'Help');
    expect(help.map((i) => i.key)).toContain('take-tour');
    expect(help.length).toBeLessThanOrEqual(5);
  });
});

describe('Take the tour in the command palette', () => {
  const context = { isGM: false, combatActive: false };

  it.each([[true, GM_TOUR], [false, PLAYER_TOUR]])('is a Help command that starts the tour (GM: %s)', (isGM, steps) => {
    const cmd = buildPaletteCommands(ui, { ...context, isGM }).find((c) => c.id === 'take-tour');
    expect(cmd.group).toBe('Help');
    expect(cmd.label).toBe('Take the tour');
    cmd.run();
    expect(tourStepsSignal.value).toBe(steps);
  });
});
