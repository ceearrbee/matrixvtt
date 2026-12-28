import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { phoneDockExpandedSignal } from '../state/ui-signals.js';
import { swipeIntent } from './phone-dock.js';

function setExpanded(handle, next) {
  phoneDockExpandedSignal.value = next;
  if (next) return;
  const feed = handle?.parentElement?.querySelector('.log-panel__feed');
  if (feed) feed.scrollTop = feed.scrollHeight;
}

const FEED = '.log-panel__feed';
const POPUPS = '[role="dialog"], [role="menu"], [role="listbox"]';

function popupOpenIn(dock) {
  return dock.querySelector(POPUPS) !== null;
}

/**
 * The tap, swipe and keyboard control for the phone chat dock.
 * Sits first inside `.chronicle`. A downward swipe collapses, an upward
 * one expands, and Escape from inside an open dock collapses it.
 */
export function PhoneDockHandle() {
  const expanded = phoneDockExpandedSignal.value;
  const ref = useRef(null);
  const startY = useRef(null);
  const swiped = useRef(false);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (e) => {
      const handle = ref.current;
      const dock = handle?.parentElement;
      if (e.key !== 'Escape' || !dock?.contains(document.activeElement)) return;
      if (popupOpenIn(dock)) return;
      setExpanded(handle, false);
      handle.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [expanded]);

  // A collapsed dock clips the feed, so a row that takes keyboard focus
  // would scroll out of view. A tap is left alone: opening the dock under
  // a finger moves the row before the tap lands.
  useEffect(() => {
    if (expanded) return undefined;
    const dock = ref.current?.parentElement;
    if (!dock) return undefined;
    let pointer = false;
    const onPointer = () => { pointer = true; };
    const onKey = () => { pointer = false; };
    const onFocusIn = (e) => {
      if (pointer || !(e.target instanceof Element) || !e.target.closest(FEED)) return;
      phoneDockExpandedSignal.value = true;
    };
    dock.addEventListener('pointerdown', onPointer, true);
    dock.addEventListener('keydown', onKey, true);
    dock.addEventListener('focusin', onFocusIn);
    return () => {
      dock.removeEventListener('pointerdown', onPointer, true);
      dock.removeEventListener('keydown', onKey, true);
      dock.removeEventListener('focusin', onFocusIn);
    };
  }, [expanded]);

  const onPointerDown = (e) => {
    startY.current = e.clientY;
    swiped.current = false;
  };
  const onPointerUp = (e) => {
    if (startY.current === null) return;
    const intent = swipeIntent(startY.current, e.clientY);
    startY.current = null;
    if (!intent) return;
    swiped.current = true;
    setExpanded(ref.current, intent === 'expand');
  };
  const onClick = () => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    setExpanded(ref.current, !phoneDockExpandedSignal.value);
  };

  return h('button', {
    type: 'button',
    class: 'phone-dock__handle',
    'data-phone-dock-handle': true,
    'aria-expanded': String(expanded),
    ref,
    onPointerDown,
    onPointerUp,
    onPointerCancel: () => { startY.current = null; },
    onClick,
  }, [
    h('span', { key: 'grip', class: 'phone-dock__grip', 'aria-hidden': 'true' }),
    h('span', { key: 'row', class: 'phone-dock__row' }, [
      'Chat log',
      h('span', { key: 'caret', class: 'phone-dock__caret', 'aria-hidden': 'true' }),
    ]),
  ]);
}
