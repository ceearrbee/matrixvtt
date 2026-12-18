/**
 * Drives the collapsed log strip for LogContainer: keeps the collapse
 * signal in step with the active tool and moves focus across the swap.
 */

import { useRef, useState, useEffect, useLayoutEffect } from 'preact/hooks';
import {
  activeMapToolSignal, oneShotMapModeSignal, logCollapsedSignal, logVersionSignal,
} from '../state/ui-signals.js';
import { activeLogTool, syncLogCollapse, shouldFocusStrip, unreadSince } from './log-collapse.js';
import { useIsMobile } from './useIsMobile.js';

// A burst of entries (an attack, its damage, the next turn) is announced once.
const UNREAD_ANNOUNCE_DELAY_MS = 1500;

function useSettled(value, delayMs) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

/**
 * @param {any} ui
 * @param {boolean} fold  false where the log takes no height from the map
 */
export function useLogCollapse(ui, fold = true) {
  // On a phone the map and the log are separate panes, so there is
  // nothing to make room for.
  const phone = useIsMobile();
  const isGM = ui?.state?.isGM?.() === true && !phone && fold;
  const tool = activeLogTool(activeMapToolSignal.value, oneShotMapModeSignal.value);
  const collapsed = logCollapsedSignal.value;

  const rootRef = useRef(/** @type {HTMLElement | null} */ (null));
  const stripRef = useRef(/** @type {HTMLElement | null} */ (null));
  const contentRef = useRef(/** @type {HTMLElement | null} */ (null));
  const shownCollapsed = useRef(false);
  const focusWasInside = useRef(false);
  const foldedAt = useRef(/** @type {Record<string, any> | null} */ (null));

  // Render runs before the DOM swap, so activeElement is still the old
  // element here; after the swap it would already be the body.
  if (collapsed !== shownCollapsed.current) {
    focusWasInside.current = !!rootRef.current?.contains(document.activeElement);
    if (collapsed) foldedAt.current = ui?.activityLog?.[0] ?? null;
  }

  // Only a folded log needs to follow new entries; the open log renders them.
  if (collapsed) logVersionSignal.value;
  const unread = collapsed ? unreadSince(ui?.activityLog ?? [], foldedAt.current) : 0;
  // Never announce more than is unread now, so a refold starts clean.
  const settledUnread = Math.min(useSettled(unread, UNREAD_ANNOUNCE_DELAY_MS), unread);

  useLayoutEffect(() => { syncLogCollapse(tool, isGM); }, [tool, isGM]);

  // Layout timing: a passive effect can run up to 100ms after the swap,
  // long enough for the dropped focus to land on the body first.
  useLayoutEffect(() => {
    const wasCollapsed = shownCollapsed.current;
    const inside = focusWasInside.current;
    shownCollapsed.current = collapsed;
    if (shouldFocusStrip(wasCollapsed, collapsed, inside)) stripRef.current?.focus();
    // "Show log" removes the button that held focus; land in the log.
    else if (wasCollapsed && !collapsed && inside) contentRef.current?.focus();
  }, [collapsed]);

  return { collapsed, tool, rootRef, stripRef, contentRef, unread, settledUnread };
}
