/** Ticking a clock from the GM panel: one scene log line per move, a toast when it fills. */
import { LOG_KINDS } from '../../utils/constants.js';
import { showErrorNotification } from '../../utils/errorHandling.js';
import { esc } from '../../utils/domHelpers.js';

export async function tickClockAndLog(ui, id, delta) {
  try {
    const next = await ui.state.tickClock(id, delta);
    if (!next) return;
    ui._log(LOG_KINDS.SCENE, `<b>${esc(next.name)}</b> ${next.filled} of ${next.segments}`);
    if (next.filled === next.segments) ui._toast?.(`${next.name} is full`, 'warn');
  } catch (err) {
    showErrorNotification(err);
  }
}
