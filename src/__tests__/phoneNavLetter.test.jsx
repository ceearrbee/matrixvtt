/** A letter for you alone shows on the phone's Table button while another pane is open. */
import { describe, it, expect, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, within } from '@testing-library/preact';
import { PhoneNav } from '../ui/table/PhoneNav.jsx';
import { handoutsSignal } from '../state/signals.js';
import { unreadChatSignal } from '../ui/notify/unread-chat.js';
import { STORAGE_KEYS } from '../utils/constants.js';

const ME = '@me:m';
const ui = /** @type {any} */ ({ widgetManager: { userId: ME, roomId: '!r:m' } });
const LETTER = { id: 'h-1', title: 'Sealed letter', content: 'x', given_to: ME };

function mount(view = 'table') {
  return within(render(h(PhoneNav, { ui, view, onView: () => {} })).container);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  handoutsSignal.value = new Map();
  unreadChatSignal.value = 0;
});

describe('PhoneNav letter badge', () => {
  it.each([['story'], ['sheet']])('marks Table when a letter waits behind the %s', (view) => {
    handoutsSignal.value = new Map([['h-1', LETTER]]);
    expect(mount(view).getByRole('button', { name: 'Table, 1 letter waiting' })).toBeTruthy();
  });

  it.each([['table'], ['dice']])('stays plain where the letter shows (%s)', (view) => {
    handoutsSignal.value = new Map([['h-1', LETTER]]);
    expect(mount(view).getByRole('button', { name: 'Table' })).toBeTruthy();
  });

  it('stays plain for a letter to someone else or one already opened', () => {
    handoutsSignal.value = new Map([['h-1', { ...LETTER, given_to: '@other:m' }], ['h-2', { ...LETTER, id: 'h-2' }]]);
    localStorage.setItem(`${STORAGE_KEYS.LETTERS_OPENED}:!r:m::${ME}`, 'h-2');
    expect(mount('story').getByRole('button', { name: 'Table' })).toBeTruthy();
  });
});
