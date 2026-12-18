/** Moves a map or a handout between the GM's side and everyone's. */
import { LOG_KINDS } from '../../utils/constants.js';
import { esc } from '../../utils/domHelpers.js';
import { EVERYONE, readersFields } from '../handout-readers.js';
import { memberDisplayName } from '../member-name.js';
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';

async function write(run, failure) {
  try {
    await run();
    return true;
  } catch (err) {
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, failure, err));
    return false;
  }
}

export const putMapDown = (ui, id) => write(() => ui.state.switchMap(id), 'Could not put this map down');
export const putMapAway = (ui) => write(() => ui.state.switchMap(null), 'Could not put this map away');

const setReaders = (ui, id, readers, failure) => write(
  () => ui.state.updateHandout(id, { ...ui.state.handouts.get(id), ...readersFields(readers) }), failure,
);

/** The story links the handout, so players in either look can open it from there. */
export async function showHandout(ui, id) {
  const { title } = ui.state.handouts.get(id);
  if (!(await setReaders(ui, id, EVERYONE, 'Could not show this handout'))) return;
  // The sender's own message is not echoed into their log.
  ui._log(LOG_KINDS.NOTE, `You show <b>${esc(title)}</b>.`);
  await ui.chat?.announceMessage(`The GM shows [[${title}]].`);
}

/** Only the GM's own log names it. A message would tell the whole room. */
export async function giveHandout(ui, id, userId) {
  const { title } = ui.state.handouts.get(id);
  if (!(await setReaders(ui, id, userId, 'Could not give this handout'))) return;
  ui._log(LOG_KINDS.NOTE, `You give <b>${esc(title)}</b> to ${esc(memberDisplayName(ui, userId))}.`);
}

export const takeBackHandout = (ui, id) => setReaders(ui, id, '', 'Could not take this handout back');
