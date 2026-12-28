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
import { logVersionSignal, tablePhaseSignal } from '../state/ui-signals.js';
import { loadMoreHistory } from './log-panel.js';
import { ChatIcon } from './icons/index.jsx';
import { LogControls } from './LogControls.jsx';
import { EmptyState } from './EmptyState.jsx';
import { isNarrativeLog } from './mode-registry.js';
import { buildLogItems, entryKey } from './log-grouping.js';
import { mergeActionCards, describeCard, cardNames } from './log-action-cards.js';
import { groupByTurn, windowBlocks } from './log-turns.js';
import { LogTurnHeader } from './LogTurnHeader.jsx';
import { LogResultCard } from './LogResultCard.jsx';
import { LogSpotlight } from './LogSpotlight.jsx';
import { SceneCard, SynthRow } from './LogRows.jsx';
import { MessageGroup } from './LogMessages.jsx';
import { LazyRequestCard } from './ask/LazyRequestCard.jsx';
import { ACTION_TYPES } from '../utils/constants.js';
import { dayLines } from './log-days.js';
import { useFollowFeed } from './hooks/use-follow-feed.js';
import { handleWikilinkClick } from './FloatingDoc.jsx';


// How many items the feed renders before the "earlier entries"
// boundary. A turn header does not count; it shows above any block that has
// a visible item. The log itself holds up to MAX_LOG_ENTRIES (2000); rendering
// all of them cost ~32,000 nodes and put ~12,000 hover-toolbar buttons in
// the tab order. A window plus a boundary keeps the live conversation
// cheap and the backlog one click away.
export const LOG_WINDOW_SIZE = 60;

const oldestOf = (item) => item?.entries?.at(-1) ?? item?.entry;
/** When the first entry of an item was made. */
const startOf = (item) => oldestOf(item)?.at;
// The first message names the group, so one more message does not remount it.
const groupKey = ({ sender, entries }) => `g-${sender}-${entryKey(entries.at(-1))}`;

export function LogPanel({ ui, move }) {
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

  const rows = {
    activeRow, setActiveRow, expanded, toggleExpanded, collapsed, toggleThread,
    pickerOpenForEventId, pickerAnchorRect, openPicker, closePicker,
  };

  // A card whose token names are gone falls back to the original messages.
  const renderCard = (card) => {
    const text = describeCard(card, cardNames(ui, card));
    if (!text) return card.entries.map((entry) => renderItem({ kind: 'action', entry }));
    return h(LogResultCard, { key: `card-${card.actionId}`, ui, card, text });
  };

  const renderItem = (item) => {
    if (item.kind === 'group') return h(MessageGroup, { key: groupKey(item), ui, group: item, threads, rows });
    if (item.kind === 'scene') {
      const e = item.entry;
      return h(SceneCard, { key: entryKey(e), entry: e, ui });
    }
    if (item.kind === 'synth') {
      const e = item.entry;
      const longKey = entryKey(e);
      return h(SynthRow, {
        key: longKey, entry: e, ui,
        expanded: !!expanded[longKey], onToggle: () => toggleExpanded(longKey),
      });
    }
    if (item.kind === 'card') return renderCard(item);
    // An announcement with no card or header of its own reads as a message.
    if (item.kind === 'action') {
      const { action, sender } = item.entry;
      const message = renderItem({ kind: 'group', sender, head: item.entry, entries: [item.entry] });
      return action.type === ACTION_TYPES.REQUEST ? h(LazyRequestCard, { key: action.action_id, ui, request: action, fallback: message }) : message;
    }
    return null;
  };

  // The log is newest-first. The page reads down, so everything is turned round here.
  const windowed = windowBlocks(blocks, windowSize);
  const newest = ui.activityLog?.[0];
  const feed = useFollowFeed(newest, {
    mine: !!newest?.sender && newest.sender === ui.widgetManager?.userId, view: `${filter} ${search}`,
  });
  const lineAbove = dayLines();
  const dayLine = (at) => {
    const label = lineAbove(at);
    return label && h('div', { key: `day-${label}`, class: 'log-day' }, h('span', null, label));
  };

  return h('div', {
    class: `log-panel log-panel--social${isNarrative ? ' log-panel--narrative' : ''}`,
  }, [
    h(LogControls, {
      search, filter,
      onSearchChange, onFilterChange,
      onLoadMore: () => loadMoreHistory(ui),
      canLoadMore,
      loading: !!ui._logLoadingHistory,
      move,
    }),
    h('div', {
      class: 'log-panel__feed',
      ref: feed.ref,
      onScroll: feed.onScroll,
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
        : [
            windowed.total > windowSize && h('button', {
              key: 'earlier',
              type: 'button',
              class: 'dbt dbt--sm log-earlier',
              'data-log-earlier': true,
              onClick: () => setWindowSize((n) => n + LOG_WINDOW_SIZE),
            }, `Show ${Math.min(LOG_WINDOW_SIZE, windowed.total - windowSize)} earlier entries`),
            ...[...windowed.blocks].reverse().flatMap((block) => {
              const items = [...block.items].reverse();
              return [
                dayLine(startOf(items[0])),
                block.hasHeader && h(LogTurnHeader, { key: `turn-${block.key}`, block, ui }),
                ...items.flatMap((item) => [dayLine(startOf(item)), renderItem(item)]),
              ];
            }),
          ],
    ),
    feed.hasNew && h('button', { key: 'new', type: 'button', class: 'dbt dbt--sm log-new', onClick: feed.toEnd }, 'New messages'),
    h(LogSpotlight, { ui, key: 'spotlight' }),
  ]);
}
