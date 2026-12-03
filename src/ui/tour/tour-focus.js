/**
 * Where focus goes when the tour closes. The popover held focus, so
 * leaving it alone would drop focus to the page body.
 */
import { FOCUSABLE } from '../modal-focus.js';

function focusElement(el) {
  if (!el.hasAttribute('tabindex') && !el.matches(FOCUSABLE)) el.setAttribute('tabindex', '-1');
  el.focus();
}

export function focusMainRegion(doc = document) {
  const main = doc.getElementById('main-content');
  if (main) focusElement(main);
}

/** The last step's element when it is still on the page, else the main region. */
export function focusTourEnd(anchor, doc = document) {
  if (!anchor?.isConnected) {
    focusMainRegion(doc);
    return;
  }
  const ownsFocus = anchor.hasAttribute('tabindex') || anchor.matches(FOCUSABLE);
  focusElement(ownsFocus ? anchor : anchor.querySelector(FOCUSABLE) ?? anchor);
}
