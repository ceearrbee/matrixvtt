/** Chat that arrives while the Journal page is up shows on the Story page button. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { h } from 'preact';
import { render, cleanup, within, act } from '@testing-library/preact';

vi.mock('../ui/LogContainer.jsx', () => ({ LogContainer: () => h('div', null, 'log') }));
vi.mock('../ui/DiceBar.jsx', () => ({ DiceBar: () => null }));
vi.mock('../ui/index-sections.js', () => ({ ScenesDrawer: () => null, JournalDrawer: () => null }));

const { Notebook } = await import('../ui/table/Notebook.jsx');
const { notebookPageSignal } = await import('../state/ui-signals.js');
const { unreadChatSignal } = await import('../ui/notify/unread-chat.js');

const mount = (props) => within(render(h(Notebook, { ui: {}, ...props })).container);

afterEach(() => {
  cleanup();
  notebookPageSignal.value = 'story';
  unreadChatSignal.value = 0;
});

describe('Notebook unread marker', () => {
  it('marks Story while a single page shows Journal', () => {
    notebookPageSignal.value = 'journal';
    unreadChatSignal.value = 3;
    const book = mount({ open: false });
    expect(book.getByRole('button', { name: 'Story, 3 unread' })).toBeTruthy();
    expect(book.getByRole('button', { name: 'Journal' })).toBeTruthy();
  });

  it('shows no marker on the Story page itself', () => {
    unreadChatSignal.value = 3;
    expect(mount({ open: false }).getByRole('button', { name: 'Story' })).toBeTruthy();
  });

  it('shows no marker when both pages lie open', () => {
    unreadChatSignal.value = 3;
    expect(mount({ open: true }).queryByRole('button', { name: /Story/ })).toBeNull();
  });

  it('follows the count', () => {
    notebookPageSignal.value = 'journal';
    const book = mount({ open: false });
    expect(book.getByRole('button', { name: 'Story' })).toBeTruthy();
    act(() => { unreadChatSignal.value = 12; });
    expect(book.getByRole('button', { name: 'Story, 12 unread' })).toBeTruthy();
  });
});
