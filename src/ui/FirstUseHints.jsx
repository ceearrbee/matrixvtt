import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import {
  activeToolGroupSignal, activeMapToolSignal, oneShotMapModeSignal,
} from '../state/ui-signals.js';
import { initiativeSignal, activeMapIdSignal } from '../state/signals.js';
import { Tour } from './tour/Tour.jsx';
import { findTourAnchor } from './tour/tour-position.js';
import { tourStepsSignal } from './tour/tour-state.js';
import { useArrivalSlot } from './use-arrival-slot.js';
import { hintSeen, markHintSeen } from './tool-hints.js';
import { FIRST_USE_STEPS, hintsTriggered } from './first-use-hints.js';

const hasAnchorOnScreen = (steps) => steps.some((s) => findTourAnchor(document, s.anchor));

/**
 * Runs the first-use hints. One shows at a time, only once the arrival
 * queue and the guided tour are both idle, and only when a step has
 * something on screen to point at. A hint counts as seen once it shows.
 */
export function FirstUseHints({ ui }) {
  return ui.state?.isGM?.() === true ? h(GmHints, { ui }) : null;
}

function GmHints({ ui }) {
  const userId = ui.widgetManager?.userId ?? null;
  const group = activeToolGroupSignal.value;
  const tool = activeMapToolSignal.value;
  const oneShot = oneShotMapModeSignal.value;
  const mapId = activeMapIdSignal.value;
  initiativeSignal.value;
  const combatActive = ui.state?.initiative?.active === true;
  const queueIdle = useArrivalSlot(ui).active === null;
  const tourRunning = tourStepsSignal.value !== null;
  const [running, setRunning] = useState(null);

  const next = hintsTriggered({ isGM: true, group, tool, oneShot, combatActive })
    .find((id) => !hintSeen(userId, id)) ?? null;

  useEffect(() => {
    if (tourRunning && running) {
      setRunning(null);
      return;
    }
    if (running || !next || !queueIdle || tourRunning) return;
    if (!hasAnchorOnScreen(FIRST_USE_STEPS[next])) return;
    markHintSeen(userId, next);
    setRunning(next);
  }, [running, next, queueIdle, tourRunning, mapId, userId]);

  if (!running) return null;
  return h(Tour, {
    key: running,
    steps: FIRST_USE_STEPS[running],
    onEnd: () => setRunning(null),
    skipLabel: 'Skip',
    doneLabel: 'Got it',
  });
}
