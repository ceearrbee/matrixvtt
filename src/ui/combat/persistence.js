
import { VTTError, ErrorType, showErrorNotification } from '../../utils/errorHandling.js';

/**
 * A copy of the live initiative that callers may change freely: the
 * live object only changes when the write lands and the bridge echoes it.
 */
export function draftInitiative(ui) {
  return structuredClone(ui.state.initiative);
}

export async function saveInitiative(ui, next) {
  try {
    await ui.state.updateInitiative(next);
    return true;
  } catch (error) {
    if (error.type === ErrorType.PERMISSION) {
      ui._toast(error.message, 'error');
      return false;
    }
    showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Failed to save initiative', error));
    return false;
  }
}
