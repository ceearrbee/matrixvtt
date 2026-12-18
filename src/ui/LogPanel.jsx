/**
 * Chat log surface.
 *
 * Discord-style author grouping: consecutive entries from the same
 * sender within a ~5-minute window collapse into ONE group with a
 * single header (color dot + display name + timestamp) and stacked
 * message bodies underneath. Synthetic entries (dice / damage / heal /
 * combat / map) never group - each renders as its own row tinted as
 * "system" output.
 *
 * Scene-root entries render as cinematic cards with eyebrow + title +
 * opening, and they interrupt grouping so a new chapter naturally
 * starts a fresh conversation.
 *
 * Filter + search live behind a popover (`LogControls`) so the resting
 * surface looks like a conversation, not a query tool.
 *
 * Hover-revealed actions (reactions, quick-react, reply, thread
 * toggle) keep the resting state calm.
 */

import { h } from 'preact';
import { useState, useEffect, useMemo } from 'preact/hooks';
import {
  logVersionSignal, replyContextSignal, tablePhaseSignal,
} from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';
import { loadMoreHistory } from './log-panel.js';
import { EmojiPicker } from './EmojiPicker.jsx';
import { ReplyIcon, ChatIcon } from './icons/index.jsx';
import { LogControls } from './LogControls.jsx';
import { Avatar } from './Avatar.jsx';
import { EmptyState } from './EmptyState.jsx';
import { isNarrativeLog } from './mode-registry.js';
import { buildLogItems, SYNTH_KINDS } from './log-grouping.js';
import { mergeActionCards, describeCard, cardNames } from './log-action-cards.js';
import { groupByTurn, windowBlocks } from './log-turns.js';
import { LogTurnHeader } from './LogTurnHeader.jsx';
import { LogResultCard } from './LogResultCard.jsx';
import { LogSpotlight } from './LogSpotlight.jsx';
import { TrustedMarkup, SceneCard, SynthRow } from './LogRows.jsx';
import { resolveWikiTokens } from './wikilink-refs.js';
import { withoutSpeakerPrefix } from './chat-log-format.js';
import { unesc } from '../utils/domHelpers.js';
import { handleWikilinkClick } from './FloatingDoc.jsx';
import { memberDisplayName } from './member-name.js';
import { sendReaction, toggleReaction } from './reactions.js';


const QUICK_REACTS = ['👍', '👎', '❤️', '😂'];

// How many items the feed renders before the "earlier entries"
// boundary. A turn header does not count; it shows above any block that has
// a visible item. The log itself holds up to MAX_LOG_ENTRIES (2000); rendering
// all of them cost ~32,000 nodes and put ~12,000 hover-toolbar buttons in
// the tab order. A window plus a boundary keeps the live conversation
// cheap and the backlog one click away.
export const LOG_WINDOW_SIZE = 60;

function displayNameFor(ui, sender) {
  if (!sender) return 'System';
  return memberDisplayName(ui, sender);
}

export function LogPanel({ ui }) {
  const logVersion = logVersionSignal.value;
  const [search, setSearch] = useState(ui._logSearch || '');
  const [filter, setFilter] = useState(ui._logFilter || 'all');

  useEffect(() => {
    if (ui._logSeeded) return;
    ui._logSeeded = true;
    const api = ui.widgetManager?.getApi?.();
    if (!api?.getMessages) return;
    let mounted = true;
    Promise.resolve(loadMoreHistory(ui)).finally(() => {
      if (!mounted) ui._logLoadingHistory = false;
    });
    return () => { mounted = false; };
  }, []);
  const [pickerOpenForEventId, setPickerOpenForEventId] = useState(null);
  const [pickerAnchorRect, setPickerAnchorRect] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const [expanded, setExpanded] = useState(/** @type {Record<string, boolean>} */ ({}));
  const [windowSize, setWindowSize] = useState(LOG_WINDOW_SIZE);
  // The row whose action toolbar is open: the one the pointer is over,
  // or the one holding keyboard focus.
  const [activeRow, setActiveRow] = useState(/** @type {string|null} */ (null));

  // Keyed on the log's version signal rather than the array, which is
  // mutated in place by ui._log(). The picker / collapse / expand state
  // below re-renders this panel often and none of it changes the grouping,
  // so without the memo every hover-action click re-walked up to 2000
  // entries through three passes.
  // A search result is a scattering of entries, so turn headers would file
  // a match under whichever turn marker happened to survive the search.
  const { blocks, threads } = useMemo(() => {
    const built = buildLogItems(ui.activityLog, filter, search);
    const merged = mergeActionCards(built.items);
    return { blocks: groupByTurn(merged, { split: !search }), threads: built.threads };
  }, [logVersion, filter, search, ui.activityLog]);

  const api = ui.widgetManager?.getApi?.();
  const canLoadMore = !!api?.getMessages && api.hasMoreHistory !== false;
  const isNarrative = isNarrativeLog(tablePhaseSignal.value);

  const onSearchChange = (v) => { setSearch(v); ui._logSearch = v; };
  const onFilterChange = (v) => { setFilter(v); ui._logFilter = v; };

  const reactions = reactionsSignal.value;

  const openPicker = (eventId, btnEl) => {
    const rect = btnEl?.getBoundingClientRect?.() ?? null;
    setPickerOpenForEventId(eventId);
    setPickerAnchorRect(rect);
  };
  const closePicker = () => {
    setPickerOpenForEventId(null);
    setPickerAnchorRect(null);
  };

  const toggleThread = (rootId) => {
    setCollapsed((prev) => ({ ...prev, [rootId]: !prev[rootId] }));
  };
  const toggleExpanded = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  // The trigger renders for every row so a keyboard user can reach the
  // toolbar at all, and so focus is not destroyed by the toolbar
  // mounting underneath it. The other six buttons are the expensive
  // part, and only the row you are on needs them.
  const renderActions = (e) => {
    if (!e.eventId || SYNTH_KINDS.has(e.kind)) return null;
    const open = activeRow === e.eventId;
    return h('div', { class: 'log-actions' }, [
      h('button', {
        key: 'trigger',
        type: 'button',
        class: 'log-actions__trigger',
        'data-log-actions-trigger': true,
        'aria-expanded': String(open),
        title: 'Message actions',
        'aria-label': 'Message actions',
        onClick: () => setActiveRow(open ? null : e.eventId),
      }, '⋯'),
      ...(!open ? [] : QUICK_REACTS.map((char) => h('button', {
        key: char,
        type: 'button',
        class: 'log-actions__react',
        title: `React with ${char}`,
        'aria-label': `React with ${char}`,
        onClick: () => sendReaction(ui, e.eventId, char),
      }, char))),
      open && h('button', {
        type: 'button',
        class: 'log-actions__more',
        title: 'More reactions',
        'aria-label': 'Open emoji picker',
        onClick: (ev) => {
          if (pickerOpenForEventId === e.eventId) {
            closePicker();
          } else {
            openPicker(e.eventId, ev.currentTarget);
          }
        },
      }, '+'),
      open && h('button', {
        type: 'button',
        class: 'log-actions__reply',
        title: 'Reply',
        'aria-label': 'Reply',
        onClick: () => {
          replyContextSignal.value = {
            rootEventId: e.threadOf || e.eventId,
            rootSender: e.sender,
            rootPreview: unesc(e.text || '').slice(0, 60),
          };
        },
      }, h(ReplyIcon, {})),
    ]);
  };

  const renderRowReactions = (e) => {
    const rowReactions = e.eventId ? (reactions.get(e.eventId) ?? []) : [];
    if (rowReactions.length === 0) return null;
    return h('div', { class: 'log-reactions' },
      rowReactions.map((r) => h('button', {
        key: r.key,
        type: 'button',
        class: 'reaction-badge',
        'data-key': r.key,
        title: r.senders.join(', '),
        onClick: () => toggleReaction(ui, e, r),
      }, `${r.key} ${r.count}`)),
    );
  };

  const renderMsgBody = (e, isFirstInGroup, headerName = null) => {
    const longKey = e.eventId || e.ts;
    const isExpanded = !!expanded[longKey];
    const bodyClass = `log-body${e.long ? ' log-body--long' : ''}${e.long && isExpanded ? ' log-body--expanded' : ''}`;
    return h('div', {
      class: `log-msg${isFirstInGroup ? ' log-msg--first' : ''}`,
      'data-event-id': e.eventId ?? undefined,
      key: e.eventId ?? e.ts,
      onPointerEnter: e.eventId ? () => setActiveRow(e.eventId) : undefined,
      onFocusIn: e.eventId ? () => setActiveRow(e.eventId) : undefined,
    }, [
      h(TrustedMarkup, { class: bodyClass, html: resolveWikiTokens(withoutSpeakerPrefix(e.html, headerName), ui) }),
      e.long && h('button', {
        type: 'button',
        class: 'log-body__more',
        'aria-expanded': String(isExpanded),
        'aria-label': isExpanded ? 'Show less of this entry' : 'Show more of this entry',
        onClick: () => toggleExpanded(longKey),
      }, isExpanded ? 'Show less' : 'Show more'),
      renderRowReactions(e),
      renderActions(e),
      e.eventId && pickerOpenForEventId === e.eventId && h(EmojiPicker, {
        anchorRect: pickerAnchorRect,
        onPick: (char) => { sendReaction(ui, e.eventId, char); closePicker(); },
        onClose: closePicker,
      }),
    ]);
  };

  const renderGroup = (group) => {
    const head = group.head;
    const name = displayNameFor(ui, group.sender);
    const lastTs = group.entries[group.entries.length - 1]?.ts;
    // Find the sender's primary token (if any) so we can show their
    // portrait/color. Token lookup is best-effort - falls back to the
    // hash-hue monogram in Avatar when nothing is found.
    const senderToken = group.sender && ui.state?.tokens
      ? Array.from(ui.state.tokens.values()).find((t) => t?.owner_user_id === group.sender)
      : null;
    return h('div', {
      class: 'log-group',
      'data-sender': group.sender,
      key: head.eventId ?? `${group.sender}-${head.ts}`,
    }, [
      h('div', { class: 'log-group__header' }, [
        h(Avatar, {
          imageUrl: senderToken?.image_url,
          name,
          color: senderToken?.color,
          size: 20,
        }),
        h('span', { class: 'log-group__name' }, name),
        h('span', { class: 'log-group__ts' }, lastTs || head.ts),
      ]),
      h('div', { class: 'log-group__bodies' },
        group.entries.map((e, i) => renderMsgBody(e, i === 0, name))),
    ]);
  };

  // A card whose token names are gone falls back to the original messages.
  const renderCard = (card) => {
    const text = describeCard(card, cardNames(ui, card));
    if (!text) return card.entries.map((entry) => renderItem({ kind: 'action', entry }));
    return h(LogResultCard, { key: `card-${card.actionId}`, card, text });
  };

  const renderItem = (item) => {
    if (item.kind === 'group') {
      // Thread replies still live under the group's *header* entry; if
      // any entry in the group has replies, surface a thread toggle at
      // the bottom of the group.
      const headEventId = item.head.eventId;
      const replies = headEventId ? (threads[headEventId] ?? []) : [];
      const node = renderGroup(item);
      if (replies.length === 0) return node;
      const isCollapsed = collapsed[headEventId] === true;
      const label = `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`;
      return h('div', { key: `g-${headEventId}` }, [
        node,
        h('div', { class: 'log-thread' }, [
          h('button', {
            type: 'button',
            class: 'log-thread-toggle',
            onClick: () => toggleThread(headEventId),
          }, label),
          !isCollapsed && h('div', {
            class: 'log-thread-replies',
            style: 'padding-left: var(--space-md); border-left: 2px solid var(--color-border-tertiary);',
          }, replies.map((r) => renderMsgBody(r, true))),
        ]),
      ]);
    }
    if (item.kind === 'scene') {
      const e = item.entry;
      return h(SceneCard, { key: e.eventId ?? `scene-${e.ts}`, entry: e, ui });
    }
    if (item.kind === 'synth') {
      const e = item.entry;
      const longKey = e.eventId || e.ts;
      return h(SynthRow, {
        key: e.eventId ?? e.ts, entry: e, ui,
        expanded: !!expanded[longKey], onToggle: () => toggleExpanded(longKey),
      });
    }
    if (item.kind === 'card') return renderCard(item);
    // An announcement with no card or header of its own reads as a message.
    if (item.kind === 'action') {
      return renderItem({ kind: 'group', sender: item.entry.sender, head: item.entry, entries: [item.entry] });
    }
    return null;
  };

  const windowed = windowBlocks(blocks, windowSize);

  return h('div', {
    class: `log-panel log-panel--social${isNarrative ? ' log-panel--narrative' : ''}`,
  }, [
    h(LogControls, {
      search, filter,
      onSearchChange, onFilterChange,
      onLoadMore: () => loadMoreHistory(ui),
      canLoadMore,
      loading: !!ui._logLoadingHistory,
    }),
    h(LogSpotlight, { ui }),
    h('div', {
      class: 'log-panel__feed',
      tabindex: -1,
      onClick: (ev) => handleWikilinkClick(ui, ev),
    },
      blocks.length === 0
        ? [h(EmptyState, {
            key: 'empty',
            Icon: ChatIcon,
            title: search || filter !== 'all' ? 'No entries match' : 'Quiet here',
            body: search || filter !== 'all'
              ? 'Try clearing the filter or search to see the full log.'
              : 'Chat, dice rolls, and combat events will appear here as play unfolds.',
          })]
        // Blocks are newest-first, so the window is the head of the list
        // and the boundary sits below it, where older entries would be.
        : [
            ...windowed.blocks.flatMap((block) => [
              block.hasHeader && h(LogTurnHeader, { key: `turn-${block.key}`, block, ui }),
              ...block.items.map(renderItem),
            ]),
            windowed.total > windowSize && h('button', {
              key: 'earlier',
              type: 'button',
              class: 'dbt dbt--sm log-earlier',
              'data-log-earlier': true,
              onClick: () => setWindowSize((n) => n + LOG_WINDOW_SIZE),
            }, `Show ${Math.min(LOG_WINDOW_SIZE, windowed.total - windowSize)} earlier entries`),
          ],
    ),
  ]);
}
