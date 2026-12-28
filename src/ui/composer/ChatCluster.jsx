/**
 * The chat half of the composer row: scene
 * banner, reply chip, speaking-mode pills, tone, persona, the input
 * itself and Send.
 *
 * It lived in DiceBar.jsx because both sit in one row on screen. They
 * are not one feature: the dice strip rolls, this speaks.
 */

import { h } from 'preact';
import { useRef, useState, useEffect, useLayoutEffect } from 'preact/hooks';
import { HelpIcon } from '../HelpIcon.jsx';
import { memberDisplayName } from '../member-name.js';
import {
  speakAsSignal, replyContextSignal, chatModeSignal, chatToneSignal, activeSceneSignal,
} from '../../state/ui-signals.js';
import { tokensSignal, charactersSignal } from '../../state/signals.js';
import { ChatTonePicker } from '../ChatTonePicker.jsx';
import { leaveScene } from '../scene-mode.js';
import { showSceneStartModal } from '../SceneStartModal.js';
import { openLongPostModal } from '../LongPostModal.js';
import { SceneIcon, LongPostIcon, PersonIcon } from '../icons/index.jsx';
import { readDraft, writeDraft, autoGrow, sendChatInput } from '../chat-composer-helpers.js';
import { shortName } from '../../utils/format.js';
import { ChatModePills } from './dice-controls.jsx';


function TonePill() {
  const [open, setOpen] = useState(false);
  const tone = chatToneSignal.value;
  const label = tone?.name ?? 'Tone';
  return h('div', { class: 'dice-bar__tone-anchor' }, [
    h('button', {
      type: 'button',
      class: `dbt dbt--sm${tone ? ' dbt--active' : ''}`,
      'data-tone-pill': true,
      'aria-haspopup': 'dialog',
      'aria-expanded': String(open),
      title: tone ? `Tone: ${tone.name} (click to change)` : 'Pick a speaking tone',
      onClick: () => setOpen((v) => !v),
    }, [
      label,
    ]),
    open && h(ChatTonePicker, { onClose: () => setOpen(false) }),
  ]);
}

// The phone's input is about 125px wide, so its hints are one or two words.
function composerPlaceholder(mode, isMobile) {
  if (mode === 'describe') return isMobile ? 'Describe' : 'Describe an action';
  if (mode === 'ooc') return isMobile ? 'Out of character' : 'Message the table out of character';
  return isMobile ? 'Message' : 'Message the table';
}

function PersonaHelp({ isGM }) {
  return isGM
    ? h(HelpIcon, { term: 'persona', label: 'What speaking as someone else does' })
    : h(HelpIcon, { term: 'personaPlayer', label: 'What speaking as your character does' });
}

function _personaOptions(ui, isGM) {
  charactersSignal.value;
  const myUserId = ui.widgetManager?.userId;
  const tokens = Array.from(ui.state.tokens.entries());
  if (isGM) return tokens;
  return tokens.filter(([, t]) => {
    if (t.owner_user_id && t.owner_user_id === myUserId) return true;
    const sheet = ui.state.characters.get(t.sheet_id);
    if (!sheet) return false;
    return sheet.claimed_by_user_id === myUserId || sheet.player_user_id === myUserId;
  });
}

export function ChatCluster({ ui, isGM, extras = null, isMobile = false }) {
  const chatRef = useRef(null);
  const clusterRef = useRef(null);
  const speakAsRef = useRef(null);
  // Subscribe so the persona dropdown, mode pills, tone pill, and reply
  // chip refresh reactively.
  tokensSignal.value;
  chatModeSignal.value;
  const replyCtx = replyContextSignal.value;
  const scene = activeSceneSignal.value;
  const personas = _personaOptions(ui, isGM);
  const mode = chatModeSignal.value;

  const roomId = ui.state?.widgetManager?.roomId || null;

  const sendChat = () => {
    const input = chatRef.current;
    if (!input) return;
    const value = input.value;
    if (!value.trim()) return;
    sendChatInput(input, roomId, (text) => ui.sendChatMessage(text));
  };
  // Enter sends. Shift+Enter inserts newline (default textarea behaviour).
  // Cmd/Ctrl+Enter also sends, matching common chat-UX expectations on
  // platforms where users habitually press the modifier.
  const onChatKey = (e) => {
    if (e.key !== 'Enter') return;
    if (e.shiftKey) return;
    if (e.isComposing) return; // IME composition; let it complete
    e.preventDefault();
    sendChat();
  };
  const onChatInput = (e) => {
    autoGrow(e.currentTarget);
    writeDraft(roomId, e.currentTarget.value);
  };

  // Restore the saved draft on mount (page reload mid-typing).
  useEffect(() => {
    const input = chatRef.current;
    if (!input || !roomId) return;
    const saved = readDraft(roomId);
    if (saved) {
      input.value = saved;
      autoGrow(input);
    }
  }, [roomId]);

  const [composerFocused, setComposerFocused] = useState(false);
  // Composer cohesion: active-scene no longer force-reveals the chip
  // stack. During long scene threads the composer stays quiet by
  // default - pills surface only on focus, on reply context, or when
  // the user has actually picked a non-default mode. The scene banner
  // still renders independently so the user can see / leave the
  // scene at a glance.
  const showChipStack = composerFocused || !!replyCtx || mode !== 'say';
  // Persona chip - a compact chip shows the current speak-as identity;
  // clicking expands the picker, which auto-collapses on a new choice.
  const [personaPickerOpen, setPersonaPickerOpen] = useState(false);
  useLayoutEffect(() => {
    if (personaPickerOpen) speakAsRef.current?.focus();
  }, [personaPickerOpen]);
  const currentPersona = personas.find(([id]) => id === speakAsSignal.value);
  const personaLabel = currentPersona ? shortName(currentPersona[1].name) : null;
  const hasMeta = !!(scene || replyCtx || showChipStack);

  // Shrinking on the way to a button in the same bar would move it from under the pointer.
  useEffect(() => {
    const bar = clusterRef.current.closest('.dice-bar');
    const onFocusOut = (e) => { if (!bar.contains(e.relatedTarget)) setComposerFocused(false); };
    bar?.addEventListener('focusout', onFocusOut);
    return () => bar?.removeEventListener('focusout', onFocusOut);
  }, []);

  return h('div', { class: 'dice-bar__chat-cluster', ref: clusterRef }, [
    hasMeta && h('div', { class: 'dice-bar__composer-meta' }, [
      scene && h('div', { class: 'scene-banner', role: 'status', 'aria-live': 'polite' }, [
        h('span', { class: 'scene-banner__icon', 'aria-hidden': 'true' }, h(SceneIcon, {})),
        h('span', { class: 'scene-banner__title' }, `Posting in: ${scene.title}`),
        h('button', {
          type: 'button',
          class: 'scene-banner__leave',
          title: 'Leave the scene; later chat goes to the main chat',
          'aria-label': 'Leave scene',
          onClick: () => leaveScene(ui),
        }, '×'),
      ]),
      replyCtx && h('div', { class: 'reply-context-chip' }, [
        h('span', null, `Replying to ${memberDisplayName(ui, replyCtx.rootSender) ?? 'a message'}: ${replyCtx.rootPreview}…`),
        h('button', {
          type: 'button',
          onClick: () => { replyContextSignal.value = null; },
          'aria-label': 'Clear reply context',
          title: 'Clear reply context',
        }, '×'),
      ]),
      showChipStack && h(ChatModePills, {}),
      showChipStack && mode === 'say' && h(TonePill, {}),
      showChipStack && !scene && h('button', {
        type: 'button',
        class: 'dbt dbt--sm scene-start-btn',
        title: 'Start a scene: every chat sent while in the scene posts under it',
        'aria-label': 'Start a scene',
        onClick: () => showSceneStartModal(ui),
      }, [h(SceneIcon, {}), ' Scene']),
    ]),
    h('div', { class: 'dice-bar__input-row', 'data-tour': 'composer' }, [
      h('div', { class: 'dice-bar__sep' }),
      mode !== 'ooc' && personas.length > 0 && h('button', {
        type: 'button',
        class: `dbt dbt--sm persona-chip${currentPersona ? ' dbt--active' : ''}`,
        'data-persona-chip': true,
        'aria-expanded': String(personaPickerOpen),
        'aria-controls': 'speak-as-select',
        'aria-haspopup': 'listbox',
        'aria-label': currentPersona ? `Speaking as ${personaLabel}, change` : 'Speak as a character',
        title: currentPersona
          ? `Speaking as ${personaLabel} (click to change)`
          : 'Click to speak as a character',
        onClick: () => setPersonaPickerOpen((v) => !v),
      }, [
        h('span', { class: 'persona-chip__icon', 'aria-hidden': 'true' }, h(PersonIcon, {})),
        h('span', { class: 'persona-chip__label' }, personaLabel ?? 'Speak as…'),
      ]),
      mode !== 'ooc' && currentPersona && h('button', {
        type: 'button',
        class: 'dbt dbt--sm persona-chip__stop',
        'aria-label': `Stop speaking as ${personaLabel}`,
        title: `Stop speaking as ${personaLabel}`,
        onClick: () => ui.setSpeakAs?.(''),
      }, '×'),
      mode !== 'ooc' && personas.length > 0 && h(PersonaHelp, { key: 'persona-help', isGM }),
      mode !== 'ooc' && personas.length > 0 && h('select', {
        id: 'speak-as-select',
        ref: speakAsRef,
        class: `dice-bar__speak-as${personaPickerOpen ? '' : ' dice-bar__speak-as--collapsed'}`,
        'aria-label': 'Speak as character',
        title: 'Speak as…',
        value: speakAsSignal.value,
        onChange: (e) => {
          ui.setSpeakAs?.(e.target.value);
          // Auto-collapse the picker after a choice - the chip will
          // reflect the new persona name.
          setPersonaPickerOpen(false);
        },
      }, [
        h('option', { value: '' }, 'Speak as yourself'),
        ...personas.map(([id, t]) =>
          h('option', { value: id, key: id }, t.name)),
      ]),
      h('label', { for: 'chat-input', class: 'sr-only' }, 'Chat message'),
      h('textarea', {
        id: 'chat-input',
        ref: chatRef,
        class: 'dice-bar__chat-input chat-input--multiline',
        rows: 1,
        placeholder: composerPlaceholder(mode, isMobile),
        autocomplete: 'off',
        'aria-label': 'Chat message input',
        title: 'Chat message input. Enter to send, Shift+Enter for newline.',
        onKeyDown: onChatKey,
        onInput: onChatInput,
        onFocus: () => setComposerFocused(true),
      }),
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm long-post-btn',
        'aria-label': 'Open full editor for a long post',
        title: 'Open the full editor for a long, multi-paragraph post',
        onClick: () => openLongPostModal({
          ui,
          syncInline: () => {
            const input = chatRef.current;
            if (!input) return;
            input.value = readDraft(roomId);
            autoGrow(input);
          },
        }),
      }, [h(LongPostIcon, {}), !isMobile && ' Long post']),
      // Mobile-only nodes spliced in by DiceBar (actions popover trigger;
      // next-turn when combat is active). Null/empty on desktop.
      ...(Array.isArray(extras) ? extras : extras ? [extras] : []),
      h('button', { class: 'dbt', id: 'chat-send', 'aria-label': 'Send chat message', title: 'Send chat message', onClick: sendChat }, 'Send'),
    ]),
  ]);
}
