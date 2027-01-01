import { showErrorNotification } from '../../utils/errorHandling.js';
import { doorPatch } from '../doors.js';

export function setDoorOpen(state, door, open) {
  return state.updateWall(door.id, doorPatch(open)).catch(showErrorNotification);
}
