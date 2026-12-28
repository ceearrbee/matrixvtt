/** A pressed control that leaves the page takes the focus with it. This hands the focus to something near, so the keyboard keeps its place. */
import { FOCUSABLE } from './modal-focus.js';

/** Dialogs and menus put the focus back themselves, a moment after they close. */
const WAIT_MS = 50;
const REMEMBERED = 10;

function take(el) {
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}

/** The parts of the page around `el`, up to the whole table. */
function regionsOf(el) {
  const regions = [];
  for (let at = el.parentElement; at && !at.matches('body, [data-shell], .table-surface'); at = at.parentElement) regions.push(at);
  return regions;
}

/** @returns {() => void} stops listening */
export function keepFocusOnPage() {
  let last = null;
  /** @type {Element[]} what had the focus, newest first */
  let before = [];
  let regions = [];
  let timer;

  const remember = (el) => {
    if (el === last) return;
    if (last) before = [last, ...before].slice(0, REMEMBERED);
    last = el;
    regions = el ? regionsOf(el) : [];
  };
  const onFocus = (e) => remember(e.target);
  // A press on the empty page gives the focus up on purpose. Safari does not focus a pressed button.
  const onPress = (e) => remember(e.target.closest?.(FOCUSABLE) ?? null);

  const rescue = () => {
    if (!last || last.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
    const near = regions.filter((region) => region.isConnected).flatMap((region) => [...region.querySelectorAll(FOCUSABLE)]);
    const table = document.querySelector('[data-shell]')?.querySelectorAll(FOCUSABLE) ?? [];
    [...near, ...before.filter((el) => el.isConnected), ...table].some(take);
  };
  const observer = new MutationObserver(() => {
    if (!last || last.isConnected) return;
    clearTimeout(timer);
    timer = setTimeout(rescue, WAIT_MS);
  });

  document.addEventListener('focusin', onFocus, true);
  document.addEventListener('pointerdown', onPress, true);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    clearTimeout(timer);
    observer.disconnect();
    document.removeEventListener('focusin', onFocus, true);
    document.removeEventListener('pointerdown', onPress, true);
  };
}
