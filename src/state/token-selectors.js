import { computed } from '@preact/signals';
import { tokensSignal, activeMapIdSignal } from './signals.js';

// A boolean computed only notifies when it flips, so a token drag or an
// HP change does not re-render readers that just ask "is the map empty?".
export const activeMapHasTokensSignal = computed(() => {
  const activeId = activeMapIdSignal.value;
  for (const token of tokensSignal.value.values()) {
    if (token.map_id === activeId) return true;
  }
  return false;
});
