/**
 * FATE and Risus announcements name the actor by their room display name,
 * not their raw Matrix ID.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/preact';
import { _kindsForTest } from '../ui/characterSheetSections.js';

function makeUi(roomMembers) {
  const announceMessage = vi.fn();
  return {
    announceMessage,
    chat: { announceMessage },
    patchEntity: vi.fn(),
    state: { canEditEntity: () => true, isGM: () => true, settings: { systemConfig: {} }, roomMembers },
    widgetManager: { userId: '@mara:hs' },
  };
}

beforeEach(() => { document.body.innerHTML = ''; });

function clickButtonAction(ui) {
  render(_kindsForTest.button_action({
    ui,
    character: { id: 'c1', fate_points: 2 },
    config: { kind: 'button_action', label: 'Compel', announce: '{actor} accepts a compel', increment_field: 'fate_points' },
  }));
  fireEvent.click(screen.getByRole('button', { name: /compel/i }));
}

describe('narrative announcement actor', () => {
  it('button_action uses the room display name', () => {
    const ui = makeUi([{ userId: '@mara:hs', displayname: 'Mara' }]);
    clickButtonAction(ui);
    expect(ui.announceMessage).toHaveBeenCalledWith('Mara accepts a compel');
  });

  it('tagged_list uses the room display name', () => {
    const ui = makeUi([{ userId: '@mara:hs', displayname: 'Mara' }]);
    render(_kindsForTest.tagged_list({
      ui,
      character: { id: 'c1', aspects: ['Brave'], fate_points: 2 },
      config: {
        kind: 'tagged_list', field: 'aspects', label: 'Aspects',
        row_action: { label: 'Invoke', announce: '{actor} invokes [{value}]' },
      },
    }));
    fireEvent.click(screen.getByRole('button', { name: /invoke/i }));
    expect(ui.announceMessage).toHaveBeenCalledWith('Mara invokes [Brave]');
  });

  it('falls back to the localpart, not the raw Matrix ID, without a member entry', () => {
    const ui = makeUi([]);
    clickButtonAction(ui);
    expect(ui.announceMessage).toHaveBeenCalledWith('mara accepts a compel');
  });
});
