const FORM_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const OWNS_KEYS = [
  '[contenteditable]:not([contenteditable="false"])',
  '[role="listbox"]',
  '[role="tablist"]',
  '[role="list"]',
  '[aria-modal="true"]',
  'dialog[open]',
].join(',');

/** True when a key press on `el` belongs to the element, not to global shortcuts. */
export function isTypingTarget(el) {
  if (!el) return false;
  if (FORM_TAGS.has(el.tagName)) return true;
  if (el.isContentEditable) return true;
  return el.closest(OWNS_KEYS) !== null;
}
