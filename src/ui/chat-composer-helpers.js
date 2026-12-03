/** Chat input helpers for DiceBar and the Composer. */

import { STORAGE_KEY_PREFIXES } from '../utils/constants.js';

// Auto-grow cap. Mirror of `max-height: 12em` on .chat-input--multiline.
// Kept as a constant rather than reading getComputedStyle each input so
// the auto-grow doesn't sample DOM state during render.
const CHAT_INPUT_MAX_PX = 168;

function draftKey(roomId) {
  return roomId ? `${STORAGE_KEY_PREFIXES.CHAT_DRAFT}${roomId}` : null;
}

export function readDraft(roomId) {
  const k = draftKey(roomId);
  if (!k) return '';
  try { return sessionStorage.getItem(k) || ''; } catch { return ''; }
}

export function writeDraft(roomId, value) {
  const k = draftKey(roomId);
  if (!k) return;
  try {
    if (value) sessionStorage.setItem(k, value);
    else sessionStorage.removeItem(k);
  } catch { /* private mode */ }
}

export function autoGrow(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, CHAT_INPUT_MAX_PX)}px`;
}

/**
 * Put `text` in the chat box and focus it, with `select` highlighted so
 * typing replaces it. The input event keeps the draft and height in step.
 * A box that already holds text is only focused, so a draft is never lost.
 * Focus waits a tick because a closing modal restores focus after us.
 */
export function prefillComposer(text, select = '') {
  const input = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('chat-input'));
  if (!input) return;
  if (input.value.trim()) {
    setTimeout(() => input.focus(), 0);
    return;
  }
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  setTimeout(() => {
    input.focus();
    const end = text.length;
    input.setSelectionRange(select ? end - select.length : end, end);
  }, 0);
}

export async function sendChatInput(input, roomId, send) {
  const value = input.value;
  input.value = '';
  writeDraft(roomId, '');
  autoGrow(input);
  const sent = await send(value);
  if (sent !== false || input.value) return;
  input.value = value;
  writeDraft(roomId, value);
  autoGrow(input);
}
