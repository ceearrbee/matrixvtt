/** A letter for you alone shows on the phone's Table button while another pane is open. */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, within, act } from '@testing-library/preact';
import { PhoneNav } from '../ui/table/PhoneNav.jsx';
import { handoutsSignal } from '../state/signals.js';
import { mobilePaneSignal, mobilePaneChosenSignal } from '../state/ui-signals.js';
import { unreadChatSignal } from '../ui/notify/unread-chat.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const ME = '@me:m';
const ui = /** @type {any} */ ({ widgetManager: { userId: ME, roomId: '!r:m' } });
const LETTER = { id: 'h-1', title: 'Sealed letter', content: 'x', given_to: ME };

function mount() {
  const view = render(h(PhoneNav, { ui, isGM: false }));
  return within(view.container);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  handoutsSignal.value = new Map();
  unreadChatSignal.value = 0;
  mobilePaneSignal.value = 'chat';
  mobilePaneChosenSignal.value = false;
});

describe('PhoneNav letter badge', () => {
  it('marks Table when a letter waits and another pane is open', () => {
    handoutsSignal.value = new Map([['h-1', LETTER]]);
    mobilePaneChosenSignal.value = true;
    mobilePaneSignal.value = 'chat';
    expect(mount().getByRole('button', { name: 'Table, 1 letter waiting' })).toBeTruthy();
  });

  it('stays plain while the Table pane is open', () => {
    handoutsSignal.value = new Map([['h-1', LETTER]]);
    expect(mount().getByRole('button', { name: 'Table' })).toBeTruthy();
  });

  it('stays plain for a letter to someone else or one already opened', () => {
    mobilePaneChosenSignal.value = true;
    handoutsSignal.value = new Map([['h-1', { ...LETTER, given_to: '@other:m' }], ['h-2', { ...LETTER, id: 'h-2' }]]);
    localStorage.setItem(`${STORAGE_KEYS.LETTERS_OPENED}:!r:m::${ME}`, 'h-2');
    expect(mount().getByRole('button', { name: 'Table' })).toBeTruthy();
  });

  it('clears when the player turns to the Table', () => {
    handoutsSignal.value = new Map([['h-1', LETTER]]);
    mobilePaneChosenSignal.value = true;
    const nav = mount();
    expect(nav.getByRole('button', { name: /letter waiting/ })).toBeTruthy();
    act(() => { mobilePaneSignal.value = 'map'; });
    expect(nav.getByRole('button', { name: 'Table' })).toBeTruthy();
  });
});
