/**
 * The notebook: journal on the left page, story on the right. It lies open
 * in the middle while no map is down, and shows one page beside a map or on a phone.
 */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { activeChannelSignal, notebookPageSignal } from '../../state/ui-signals.js';
import { CHANNEL_KEYS } from '../../utils/constants.js';
import { LogContainer } from '../LogContainer.jsx';
import { DiceBar } from '../DiceBar.jsx';
import { setAccessibilitySetting } from '../settings-helpers.js';
import { unreadChatSignal } from '../notify/unread-chat.js';
import { ScenesDrawer, JournalDrawer } from '../index-sections.js';
import { isAreaLocked } from '../guides/guide-view.js';

const PAGES = /** @type {const} */ ([['story', 'Story'], ['journal', 'Journal']]);

// Both pages stay mounted, so turning a page or putting a map down keeps a
// half-written message and the caret in it.
/** `position` is where it lies beside a map: 'side' or 'bottom'. */
export function Notebook({ ui, open, phone = false, position = 'side' }) {
  const paged = !open || phone;
  const page = notebookPageSignal.value;
  const channel = activeChannelSignal.value;
  // Chat counts as unread while Story is hidden, so its button carries the count.
  const unread = paged && page !== 'story' ? unreadChatSignal.value : 0;
  const other = position === 'side' ? 'bottom' : 'side';
  const move = open || phone ? undefined : { label: `Move to ${other}`, run: () => setAccessibilitySetting('story_position', other) };
  const inScenes = channel?.startsWith(CHANNEL_KEYS.SCENE_PREFIX) === true;

  useEffect(() => { if (inScenes) notebookPageSignal.value = 'story'; }, [channel]);

  return h('div', {
    class: 'notebook',
    ...(open ? { 'data-tour': 'middle' } : {}),
    'data-open': String(!paged),
    role: open ? 'main' : 'complementary',
    'aria-label': 'Notebook',
    ...(open ? { id: 'main-content', tabindex: -1 } : {}),
  }, [
    paged && h('div', { class: 'notebook__pages', key: 'pages', role: 'group', 'aria-label': 'Notebook page' }, [
      ...PAGES.map(([key, label]) => {
        const news = key === 'story' && unread > 0;
        return h('button', {
          key,
          type: 'button',
          class: 'notebook__page-btn',
          ...(key === 'journal' ? { 'data-tour': 'journal' } : {}),
          'aria-pressed': String(page === key),
          ...(news ? { 'aria-label': `${label}, ${unread} unread` } : {}),
          onClick: () => { notebookPageSignal.value = key; },
        }, [label, news && h('span', { class: 'menu-badge', 'aria-hidden': 'true' }, unread > 9 ? '9+' : String(unread))]);
      }),
    ]),
    h('section', {
      class: 'notebook__page notebook__page--journal', key: 'journal', 'data-page': 'journal', 'data-tour': 'journal',
      'aria-label': 'Journal', hidden: paged && page !== 'journal',
    }, [
      !paged && h('h2', { class: 'notebook__title' }, 'Journal'),
      !isAreaLocked(ui, 'handouts') && h(JournalDrawer, { ui, key: 'journal' }),
      h('h3', { class: 'notebook__subtitle' }, 'Scenes'),
      h(ScenesDrawer, { ui, key: 'scenes' }),
    ]),
    h('section', {
      class: 'notebook__page chronicle', key: 'story', 'data-page': 'story', 'data-tour': 'story',
      'aria-label': 'Story', hidden: paged && page !== 'story',
    }, [
      !paged && h('h2', { class: 'notebook__title' }, 'Story'),
      h(LogContainer, { ui, fold: false, move, key: 'log' }),
      h(DiceBar, { ui, dice: false, key: 'dice' }),
    ]),
  ]);
}
