import { h, render } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { ClassicShell } from './ClassicShell.jsx';
import { VttLoading } from './VttLoading.jsx';
import { useTableShell } from './useTableShell.js';
import { useKeyboardShortcuts } from './useKeyboardShortcuts.js';
import { tableLookOn } from './look.js';
import { ensureToasterMounted } from './notifications.js';

export function App({ ui }) {
  useKeyboardShortcuts(ui);

  // Mount Sonner before the first toast fires so its useEffect subscription
  // is active when an initial knock notice or error arrives.
  useEffect(() => {
    ensureToasterMounted();
  }, []);

  // One-shot cleanup: the conversation-first shell retired the
  // per-room layout dichotomy, so any leftover `vtt-layout:*`
  // stamps from older builds are dead weight. Sweep them on mount.
  useEffect(() => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k?.startsWith('vtt-layout:')) localStorage.removeItem(k);
      }
    } catch { /* ETP-blocked storage; ignore */ }
  }, []);

  const wantsTable = tableLookOn();
  const { TableShell, pending } = useTableShell(wantsTable);
  // Classic stays up while Table loads after a switch. At startup nothing is up
  // yet, and mounting Classic first would flash it and build the map twice.
  const classicUp = useRef(false);
  const waiting = pending && !classicUp.current;
  classicUp.current = !TableShell && !waiting;
  // The page's own loader is still in the container, and this takes its place.
  if (waiting) return h(VttLoading, { text: 'Connecting…' });
  return h(TableShell ?? ClassicShell, { ui });
}

export function mountApp(container, ui) {
  render(h(ErrorBoundary, null, h(App, { ui })), container);
}
