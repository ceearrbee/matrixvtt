/** Where the notebook lies on a desk: beside the map, or below it. */
import { storyPositionSignal } from '../../state/ui-signals.js';
import { useMediaQuery } from '../hooks/use-media-query.js';

/** Below this the column squeezes the map and the name cards. */
const WIDE = '(min-width: 1100px)';

export const storyPosition = (chosen, wide) => chosen ?? (wide ? 'side' : 'bottom');

export const useStoryPosition = () => storyPosition(storyPositionSignal.value, useMediaQuery(WIDE));
