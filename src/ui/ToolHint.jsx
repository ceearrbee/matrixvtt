import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { activeMapToolSignal } from '../state/ui-signals.js';
import { tourRunningSignal } from './tour/tour-state.js';
import { guideOpenSignal } from './guide-state.js';
import { TOOL_HINTS, hintForTool, hintSeen, markHintSeen } from './tool-hints.js';

/**
 * One line, the first time the GM opens the wall or light tools.
 * It counts as seen once shown, goes when the tool changes, and has a
 * button to dismiss it early.
 */
export function ToolHint({ ui }) {
  const userId = ui.widgetManager?.userId ?? null;
  const isGM = ui.state?.isGM?.() === true;
  const wanted = isGM ? hintForTool(activeMapToolSignal.value) : null;
  const [shown, setShown] = useState(null);

  useEffect(() => {
    if (wanted && wanted !== shown && !hintSeen(userId, wanted)) {
      markHintSeen(userId, wanted);
      setShown(wanted);
    } else if (!wanted && shown) {
      setShown(null);
    }
  }, [wanted, shown, userId]);

  if (!shown || shown !== wanted || tourRunningSignal.value || guideOpenSignal.value) return null;
  return h('div', { class: 'map-hint tool-hint', role: 'status' }, [
    h('p', { class: 'tool-hint__text' }, TOOL_HINTS[shown]),
    h('button', {
      type: 'button', class: 'dbt dbt--sm', 'aria-label': 'Dismiss hint',
      onClick: () => setShown(null),
    }, 'Got it'),
  ]);
}
