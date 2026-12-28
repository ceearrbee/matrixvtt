/**
 * Bottom navigation for the phone layout (≤768px).
 *
 * The desktop three-column shell collapses to a single main area that shows
 * one surface at a time; this bar switches between them by setting
 * `mobilePaneSignal` (mirrored to `data-mobile-pane` on `.shell`, where the
 * mobile CSS does the show/hide). Hidden on desktop via CSS.
 *
 * Four panes map onto the four shell regions:
 *   chat    → the conversation log
 *   map     → the Konva map
 *   panel   → the right rail (Sheet / Combat sidebar / Party, by ui mode)
 *   journal → the left IconRail (channels / scenes / journal / GM)
 *
 * The Panel tab's icon + label track the active mode, mirroring the
 * right-rail default (Sheet, or Combat while an initiative order runs).
 * A player with a map starts on Map until a tab is tapped (phone-layout.js).
 */
import { h } from 'preact';
import { tablePhaseSignal, mobilePaneSignal, mobilePaneChosenSignal, openIconRailDrawerSignal } from '../state/ui-signals.js';
import { ICON_RAIL_DRAWERS } from '../utils/constants.js';
import { isAreaLocked } from './guides/guide-view.js';
import { labelFor } from './mode-registry.js';
import { unreadChatSignal } from './notify/unread-chat.js';
import { phoneLayout } from './phone-layout.js';
import { useIsMobile } from './useIsMobile.js';
import { ChatIcon, MapsIcon, BookIcon } from './icons/index.jsx';

// The Journal pane is the left rail, which is empty while no drawer is open.
function openJournalDrawer(ui) {
  const { JOURNAL, SCENES } = ICON_RAIL_DRAWERS;
  const locked = isAreaLocked(ui, 'handouts');
  const open = openIconRailDrawerSignal.value;
  if (!open || (locked && open === JOURNAL)) openIconRailDrawerSignal.value = locked ? SCENES : JOURNAL;
}

export function MobileTabBar({ ui }) {
  const isMobile = useIsMobile();
  const active = phoneLayout(ui, isMobile).pane;
  const phase = tablePhaseSignal.value;
  const panel = labelFor(phase);
  const unread = unreadChatSignal.value;

  const tabs = /** @type {{ pane: 'chat'|'map'|'panel'|'journal', Icon: any, label: string }[]} */ ([
    { pane: 'chat', Icon: ChatIcon, label: 'Chat' },
    { pane: 'map', Icon: MapsIcon, label: 'Map' },
    { pane: 'panel', Icon: panel.Icon, label: panel.label },
    { pane: 'journal', Icon: BookIcon, label: 'Journal' },
  ]);

  // Honest navigation, not a tablist: each button swaps the whole
  // mobile view, and tab roles would promise arrow-key semantics this
  // bar never had.
  return h('nav', { class: 'mobile-tab-bar', 'aria-label': 'Main views' },
    tabs.map((t) => {
      const isActive = active === t.pane;
      const badge = t.pane === 'chat' && !isActive && unread > 0 ? unread : 0;
      return h('button', {
        key: t.pane,
        type: 'button',
        class: `mobile-tab-bar__tab${isActive ? ' mobile-tab-bar__tab--active' : ''}`,
        'data-mobile-tab': t.pane,
        ...(isActive ? { 'aria-current': 'page' } : {}),
        'aria-label': badge ? `${t.label}, ${badge} unread` : t.label,
        onClick: () => {
          mobilePaneChosenSignal.value = true;
          mobilePaneSignal.value = t.pane;
          if (t.pane === 'journal') openJournalDrawer(ui);
        },
      }, [
        h('span', { class: 'mobile-tab-bar__icon', 'aria-hidden': 'true' }, [
          t.Icon && h(t.Icon, {}),
          badge ? h('span', { class: 'mobile-tab-bar__badge' }, badge > 9 ? '9+' : String(badge)) : null,
        ]),
        h('span', { class: 'mobile-tab-bar__label' }, t.label),
      ]);
    }),
  );
}
