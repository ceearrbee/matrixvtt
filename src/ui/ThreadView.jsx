
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { logVersionSignal, replyContextSignal } from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';
import { LazyEmojiPicker } from './LazyEmojiPicker.jsx';
import { sendChatMessage } from './chat-send.js';
import { sendReaction, toggleReaction } from './reactions.js';
import { SYNTH_KINDS } from './log-grouping.js';
import { LogKindIcon } from './LogKindIcon.jsx';
import { unesc } from '../utils/domHelpers.js';

const QUICK_REACTS = ['👍', '👎', '❤️', '😂'];

function TrustedMarkup({ class: cls, html }) {
  // eslint-disable-next-line vtt/no-raw-html-interpolation -- log producers escape user fields with esc() (logPanelEscaping.test.js)
  return h('span', { class: cls, dangerouslySetInnerHTML: { __html: html } });
}

function authorOf(sender) {
  if (!sender) return 'Someone';
  const idx = sender.indexOf(':');
  return idx > 1 ? sender.slice(1, idx) : sender;
}

/**
 * Renders a single thread: the root message identified by rootEventId,
 * all replies (entries with threadOf === rootEventId), reaction badges,
 * quick-react buttons, and a reply input.
 *
 * `emptyText` marks a thread whose root may be missing from the log: the
 * sender of a page's comment anchor never gets it back as a log row.
 *
 * @param {{ ui: object, rootEventId: string, emptyText?: string }} props
 */
export function ThreadView({ ui, rootEventId, emptyText }) {
  logVersionSignal.value;

  const [pickerOpenForEventId, setPickerOpenForEventId] = useState(null);
  const [pickerAnchorRect, setPickerAnchorRect] = useState(null);
  const [replyText, setReplyText] = useState('');

  const reactions = reactionsSignal.value;

  const root = ui.activityLog.find((e) => e.eventId === rootEventId) ?? null;
  const replies = ui.activityLog.filter(
    (e) => e.threadOf === rootEventId,
  );

  const openPicker = (eventId, btnEl) => {
    const rect = btnEl?.getBoundingClientRect?.() ?? null;
    setPickerOpenForEventId(eventId);
    setPickerAnchorRect(rect);
  };
  const closePicker = () => {
    setPickerOpenForEventId(null);
    setPickerAnchorRect(null);
  };

  const renderRow = (e) => {
    const rowReactions = e.eventId ? (reactions.get(e.eventId) ?? []) : [];
    const isSynth = SYNTH_KINDS.has(e.kind);
    return h('div', { class: 'log-row thread-row', 'data-event-id': e.eventId ?? undefined, key: e.eventId ?? e.ts }, [
      !isSynth && h('div', { class: 'thread-row__author' }, [
        h('span', { class: 'thread-row__avatar', 'aria-hidden': 'true', title: e.sender || '' },
          authorOf(e.sender).slice(0, 2).toUpperCase()),
        h('span', { class: 'thread-row__author-name', title: e.sender || '' }, authorOf(e.sender)),
        h('span', { class: 'thread-row__ts' }, e.ts),
      ]),
      h('div', { class: 'log-entry' }, [
        isSynth && h(LogKindIcon, { kind: e.kind }),
        h(TrustedMarkup, { class: 'log-body', html: e.html }),
        isSynth && h('span', { class: 'log-ts' }, e.ts),
      ]),
      rowReactions.length > 0 && h('div', { class: 'log-reactions' },
        rowReactions.map((r) => h('button', {
          key: r.key,
          type: 'button',
          class: 'reaction-badge thread-reaction-badge',
          'data-key': r.key,
          title: r.senders.join(', '),
          onClick: () => toggleReaction(ui, e, r),
        }, `${r.key} ${r.count}`)),
      ),
      e.eventId && !isSynth && h('div', { class: 'log-quick-react' }, [
        ...QUICK_REACTS.map((char) => h('button', {
          key: char,
          type: 'button',
          class: 'quick-react-btn',
          title: `React with ${char}`,
          'aria-label': `React with ${char}`,
          onClick: () => sendReaction(ui, e.eventId, char),
        }, char)),
        h('button', {
          type: 'button',
          class: 'log-picker-btn',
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
      ]),
      e.eventId && pickerOpenForEventId === e.eventId && h(LazyEmojiPicker, {
        anchorRect: pickerAnchorRect,
        onPick: (char) => {
          sendReaction(ui, e.eventId, char);
          closePicker();
        },
        onClose: closePicker,
      }),
    ]);
  };

  const onSendReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text) return;
    replyContextSignal.value = {
      rootEventId,
      rootSender: root?.sender ?? '',
      rootPreview: unesc(root?.text ?? '').slice(0, 60),
    };
    await sendChatMessage(ui, text);
    setReplyText('');
  };

  if (!root && replies.length === 0 && !emptyText) {
    return h('div', { class: 'thread-view thread-view--empty' }, 'Scene not found.');
  }

  return h('div', { class: 'thread-view' }, [
    root && h('div', { class: 'thread-view__root' }, renderRow(root)),
    emptyText && replies.length === 0 && h('p', { class: 'form-hint' }, emptyText),
    replies.length > 0 && h('div', { class: 'thread-view__replies' }, replies.map(renderRow)),
    h('form', { class: 'thread-view__reply-input', onSubmit: onSendReply }, [
      h('label', { for: 'thread-reply-input', class: 'sr-only' }, 'Reply'),
      h('input', {
        type: 'text',
        id: 'thread-reply-input',
        class: 'thread-reply-input',
        placeholder: 'Reply…',
        value: replyText,
        autocomplete: 'off',
        'aria-label': 'Reply',
        onInput: (ev) => setReplyText(ev.target.value),
      }),
      h('button', {
        type: 'submit',
        class: 'dbt dbt--sm',
        disabled: !replyText.trim(),
      }, 'Send'),
    ]),
  ]);
}
