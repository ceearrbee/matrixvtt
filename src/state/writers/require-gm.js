import { isGM } from '../reader.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';

export function requireGM(sm, action) {
  if (!isGM(sm)) throw new VTTError(ErrorType.PERMISSION, `Only the GM can ${action}.`);
}
