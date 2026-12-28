import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import {
  activeToolGroupSignal, activeMapToolSignal, oneShotMapModeSignal,
} from '../state/ui-signals.js';
import { initiativeSignal, activeMapIdSignal } from '../state/signals.js';
import { Tour } from './tour/Tour.jsx';
import { findTourAnchor } from './tour/tour-position.js';
import { tourRunningSignal } from './tour/tour-state.js';
import { useArrivalSlot } from './use-arrival-slot.js';
import { hintSeen, markHintSeen } from './tool-hints.js';
import { FIRST_USE_STEPS, hintsTriggered } from './first-use-hints.js';

const hasAnchorOnScreen = (steps) => steps.some((s) => findTourAnchor(document, s.anchor));
/** What the reader works in, which a hint would cover. */
const IN_USE = '.floating-popup, .modal-overlay, .token-action-bar';
const TEXT_FIELD = 'input, textarea, [contenteditable="true"]';

/**
 * Runs first-use hints for a shell. One shows at a time, only once the
 * arrival queue and the guided tour are both idle, and only when a step has
 * something on screen to point at. A hint counts as seen once it shows.
 * @param {{ ui: any, wanted: string[], stepsFor: (id: string) => readonly any[],
 *   arrival?: { checklist?: boolean, tour?: boolean, recap?: boolean }, quiet?: boolean, pane?: string }} props
 * `arrival` is what the shell tells its arrival slot. `quiet` holds hints back and ends one that is open.
 * A change of `pane` ends it too, because its control leaves the screen.
 */
export function HintRunner({ ui, wanted, stepsFor, arrival, quiet = false, pane = '' }) {
  const userId = ui.widgetManager?.userId ?? null;
  const queueIdle = useArrivalSlot(ui, arrival).active === null;
  const busy = tourRunningSignal.value || quiet;
  const [running, setRunning] = useState(/** @type {string | null} */ (null));
  const [, retry] = useState(0);

  const next = wanted.find((id) => !hintSeen(userId, id)) ?? null;

  useEffect(() => { setRunning(null); }, [pane]);
  // Runs after every render, because a pane or panel change can bring an anchor on screen.
  useEffect(() => {
    if (busy && running) {
      setRunning(null);
      return undefined;
    }
    if (running || !next || !queueIdle || busy) return undefined;
    if (!hasAnchorOnScreen(stepsFor(next)) || document.querySelector(IN_USE)) return undefined;
    // A hint takes focus, so it waits until the reader stops typing.
    const held = document.activeElement;
    if (held?.matches(TEXT_FIELD)) {
      const onLeave = () => retry((n) => n + 1);
      held.addEventListener('focusout', onLeave, { once: true });
      return () => held.removeEventListener('focusout', onLeave);
    }
    markHintSeen(userId, next);
    setRunning(next);
    return undefined;
  });

  if (!running || busy) return null;
  return h(Tour, {
    key: running,
    steps: stepsFor(running),
    onEnd: () => setRunning(null),
    skipLabel: 'Skip',
    doneLabel: 'Got it',
  });
}

/** The hints of Classic, which are for the GM. */
export function FirstUseHints({ ui }) {
  return ui.state?.isGM?.() === true ? h(GmHints, { ui }) : null;
}

function GmHints({ ui }) {
  initiativeSignal.value; activeMapIdSignal.value;
  const wanted = hintsTriggered({
    isGM: true,
    group: activeToolGroupSignal.value,
    tool: activeMapToolSignal.value,
    oneShot: oneShotMapModeSignal.value,
    combatActive: ui.state?.initiative?.active === true,
  });
  return h(HintRunner, { ui, wanted, stepsFor: (id) => FIRST_USE_STEPS[id] });
}
