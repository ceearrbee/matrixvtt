import {
  mobilePaneSignal, mobilePaneChosenSignal, phoneDockExpandedSignal,
} from '../state/ui-signals.js';
import { phoneDockActive, defaultPhonePane } from './phone-dock.js';

/**
 * What the phone shell shows right now: the pane in front, whether the
 * chat dock is on, and whether it is open. Reads signals, so a
 * component that calls it re-renders when any of them change.
 */
export function phoneLayout(ui, isMobile) {
  const hasMap = !!ui.state?.map;
  const picked = mobilePaneSignal.value;
  const chosen = mobilePaneChosenSignal.value;
  const open = phoneDockExpandedSignal.value;

  const dock = phoneDockActive({ isMobile });
  const pane = defaultPhonePane({ dock, hasMap, chosen }) ?? picked;
  return { dock, pane, expanded: dock && pane === 'map' && open };
}
