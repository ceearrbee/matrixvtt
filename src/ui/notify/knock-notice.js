/**
 * Tells the GM when someone asks to join, once per request. Requests are
 * approved in the Party tab (People, in Table), which a GM may not have open.
 */

import { effect } from '@preact/signals';
import { pendingKnocksSignal } from '../../state/signals.js';
import { tableLookOn } from '../look.js';

function nameOf(knock) {
  if (knock.displayname) return knock.displayname;
  const colon = knock.userId.indexOf(':');
  return colon > 1 ? knock.userId.slice(1, colon) : knock.userId;
}

export function watchKnocks(ui) {
  const announced = new Set();
  return effect(() => {
    const knocks = pendingKnocksSignal.value;
    if (!ui.state.isGM?.()) return;
    for (const knock of knocks) {
      if (announced.has(knock.userId)) continue;
      announced.add(knock.userId);
      ui._toast(`${nameOf(knock)} asked to join. Let them in from ${tableLookOn() ? 'People' : 'the Party tab'}.`, 'info');
    }
  });
}
