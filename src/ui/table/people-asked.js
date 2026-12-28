import { npcsSignal } from '../../state/signals.js';
import { activeTabSignal, fullSheetOpenSignal, selectedNPCIdSignal } from '../../state/ui-signals.js';
import { TABS } from '../../utils/constants.js';

/** Whether what was asked for is a list of people: the party, or the NPCs while none is chosen. */
export function isPeopleAsked() {
  if (!fullSheetOpenSignal.value) return false;
  const tab = activeTabSignal.value;
  return tab === TABS.PARTY || (tab === TABS.NPC && !npcsSignal.value.has(selectedNPCIdSignal.value));
}
