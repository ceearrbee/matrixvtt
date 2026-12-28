/**
 * Chat messages in the log: one author's run of messages under a header, and
 * each message with its reactions, actions and replies. LogPanel owns the
 * open row, picker and fold state and passes it as `rows`.
 */
import { h, Fragment } from 'preact';
import { reactionsSignal } from '../state/signals.js';
import { replyContextSignal } from '../state/ui-signals.js';
import { unesc } from '../utils/domHelpers.js';
import { Avatar } from './Avatar.jsx';
import { LazyEmojiPicker } from './LazyEmojiPicker.jsx';
import { TrustedMarkup } from './LogRows.jsx';
import { withoutSpeakerPrefix } from './chat-log-format.js';
import { nextTabIndex } from './hooks/use-roving-tabindex.js';
import { ReplyIcon } from './icons/index.jsx';
import { SYNTH_KINDS, entryKey } from './log-grouping.js';
import { memberDisplayName } from './member-name.js';
import { sendReaction, toggleReaction } from './reactions.js';
import { resolveWikiTokens } from './wikilink-refs.js';

const QUICK_REACTS = ['👍', '👎', '❤️', '😂'];
const STOPS = '.log-body__more, .reaction-badge, .log-actions button';

// A message is one Tab stop, its actions button. Arrow keys reach the others.
function onRowKeyDown(e) {
  if (!e.target.matches?.(STOPS)) return;
  const stops = [...e.currentTarget.querySelectorAll(STOPS)];
  const next = nextTabIndex(e.key, stops.indexOf(e.target), stops.length);
  if (next === null) return;
  e.preventDefault();
  stops[next].focus();
}

// The trigger renders for every row so a keyboard user can reach the
// toolbar at all, and so focus is not destroyed by the toolbar
// mounting underneath it. The other six buttons are the expensive
// part, and only the row you are on needs them.
function Actions({ ui, entry: e, rows }) {
  const open = rows.activeRow === e.eventId;
  return h('div', { class: 'log-actions' }, [
    h('button', {
      key: 'trigger',
      type: 'button',
      class: 'log-actions__trigger',
      'data-log-actions-trigger': true,
      'aria-expanded': String(open),
      title: 'Message actions',
      'aria-label': 'Message actions',
      onClick: () => rows.setActiveRow(e.eventId),
    }, '⋯'),
    ...(!open ? [] : QUICK_REACTS.map((char) => h('button', {
      key: char,
      type: 'button',
      tabindex: -1,
      class: 'log-actions__react',
      title: `React with ${char}`,
      'aria-label': `React with ${char}`,
      onClick: () => sendReaction(ui, e.eventId, char),
    }, char))),
    open && h('button', {
      key: 'more',
      type: 'button',
      tabindex: -1,
      class: 'log-actions__more',
      title: 'More reactions',
      'aria-label': 'Open emoji picker',
      onClick: (ev) => {
        if (rows.pickerOpenForEventId === e.eventId) rows.closePicker();
        else rows.openPicker(e.eventId, ev.currentTarget);
      },
    }, '+'),
    open && h('button', {
      key: 'reply',
      type: 'button',
      tabindex: -1,
      class: 'log-actions__reply',
      title: 'Reply',
      'aria-label': 'Reply',
      onClick: () => {
        replyContextSignal.value = {
          rootEventId: e.threadOf || e.eventId,
          rootSender: e.sender,
          rootPreview: unesc(e.text || '').slice(0, 60),
        };
        document.getElementById('chat-input')?.focus();
      },
    }, h(ReplyIcon, {})),
  ]);
}

function Reactions({ ui, entry }) {
  const reactions = (entry.eventId && reactionsSignal.value.get(entry.eventId)) || [];
  if (reactions.length === 0) return null;
  return h('div', { class: 'log-reactions' },
    reactions.map((r) => h('button', {
      key: r.key,
      type: 'button',
      tabindex: -1,
      class: 'reaction-badge',
      'data-key': r.key,
      title: r.senders.join(', '),
      onClick: () => toggleReaction(ui, entry, r),
    }, `${r.key} ${r.count}`)),
  );
}

// Classic's composer shrinks when it loses the focus, which would move the button away before the press ends.
function keepFocus(e) {
  if (e.target.closest(STOPS)) e.preventDefault();
}

function Message({ ui, entry: e, first, headerName = null, rows }) {
  const longKey = entryKey(e);
  const isExpanded = !!rows.expanded[longKey];
  const hasActions = !!e.eventId && !SYNTH_KINDS.has(e.kind);
  const open = e.eventId ? () => rows.setActiveRow(e.eventId) : undefined;
  return h('div', {
    class: `log-msg${first ? ' log-msg--first' : ''}`,
    'data-event-id': e.eventId ?? undefined,
    onPointerEnter: open,
    onFocusIn: open,
    onKeyDown: onRowKeyDown,
    onMouseDown: keepFocus,
  }, [
    h(TrustedMarkup, {
      class: `log-body${e.long ? ' log-body--long' : ''}${e.long && isExpanded ? ' log-body--expanded' : ''}`,
      html: resolveWikiTokens(withoutSpeakerPrefix(e.html, headerName), ui),
    }),
    e.long && h('button', {
      type: 'button',
      class: 'log-body__more',
      tabindex: hasActions ? -1 : 0,
      'aria-expanded': String(isExpanded),
      'aria-label': isExpanded ? 'Show less of this entry' : 'Show more of this entry',
      onClick: () => rows.toggleExpanded(longKey),
    }, isExpanded ? 'Show less' : 'Show more'),
    h(Reactions, { ui, entry: e }),
    hasActions && h(Actions, { ui, entry: e, rows }),
    e.eventId && rows.pickerOpenForEventId === e.eventId && h(LazyEmojiPicker, {
      anchorRect: rows.pickerAnchorRect,
      onPick: (char) => { sendReaction(ui, e.eventId, char); rows.closePicker(); },
      onClose: rows.closePicker,
    }),
  ]);
}

function Thread({ ui, rootId, replies, rows }) {
  const label = `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}`;
  const open = rows.collapsed[rootId] !== true;
  return h('div', { class: 'log-thread' }, [
    h('button', {
      type: 'button', class: 'log-thread-toggle', 'aria-expanded': String(open), onClick: () => rows.toggleThread(rootId),
    }, label),
    open && h('div', { class: 'log-thread-replies' },
      [...replies].reverse().map((r) => h(Message, { key: entryKey(r), ui, entry: r, first: true, rows }))),
  ]);
}

/** `group.entries` and `threads` are newest-first, as the log is. They show oldest first. */
export function MessageGroup({ ui, group, threads, rows }) {
  const entries = [...group.entries].reverse();
  const name = group.sender ? memberDisplayName(ui, group.sender) : 'System';
  // Find the sender's primary token (if any) so we can show their
  // portrait/color. Token lookup is best-effort - falls back to the
  // hash-hue monogram in Avatar when nothing is found.
  const senderToken = group.sender && ui.state?.tokens
    ? Array.from(ui.state.tokens.values()).find((t) => t?.owner_user_id === group.sender)
    : null;
  return h('div', { class: 'log-group', 'data-sender': group.sender }, [
    h('div', { class: 'log-group__header' }, [
      h(Avatar, { imageUrl: senderToken?.image_url, name, color: senderToken?.color, size: 20 }),
      h('span', { class: 'log-group__name' }, name),
      h('span', { class: 'log-group__ts' }, entries[0].ts),
    ]),
    h('div', { class: 'log-group__bodies' }, entries.map((e, i) => {
      const replies = (e.eventId && threads[e.eventId]) || [];
      return h(Fragment, { key: entryKey(e) }, [
        h(Message, { ui, entry: e, first: i === 0, headerName: name, rows }),
        replies.length > 0 && h(Thread, { ui, rootId: e.eventId, replies, rows }),
      ]);
    })),
  ]);
}
