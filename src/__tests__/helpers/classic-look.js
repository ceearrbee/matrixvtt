/** Import this in a test of the Classic shell that mounts the whole App. Table is the default look. */
import { lookSignal } from '../../state/ui-signals.js';
import { LOOKS } from '../../utils/ui-constants.js';

lookSignal.value = LOOKS.CLASSIC;
