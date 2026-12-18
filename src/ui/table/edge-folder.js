/** The edge folder's tabs, and which one is open as the moment changes. Pure, so tests need no DOM. */

export const TAB = Object.freeze({
  PLAY: 'play', MAP: 'map', DRAW: 'draw', FIGHT: 'fight', MORE: 'more', TOKEN: 'token', ME: 'me', TURN: 'turn',
});

const LABELS = Object.freeze({
  [TAB.PLAY]: 'Play', [TAB.MAP]: 'Map', [TAB.DRAW]: 'Draw', [TAB.FIGHT]: 'Fight', [TAB.MORE]: 'More', [TAB.ME]: 'Me', [TAB.TURN]: 'Turn',
});

const tab = (id, label = LABELS[id], moment = false) => ({ id, label, moment });

/** The first word of a name, short enough for a tab that reads down. */
export const shortName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'Token';

/**
 * Tabs from top to bottom. A moment tab (the selected token, your turn) is on top and leaves with the moment.
 * @param {{ isGM: boolean, tokenLabel?: string | null, hasCharacter?: boolean, myTurn?: boolean }} view
 */
export function folderTabs({ isGM, tokenLabel = null, hasCharacter = false, myTurn = false }) {
  return [
    isGM && tokenLabel && tab(TAB.TOKEN, tokenLabel, true),
    !isGM && myTurn && tab(TAB.TURN, undefined, true),
    !isGM && hasCharacter && tab(TAB.ME),
    tab(TAB.PLAY),
    isGM && tab(TAB.MAP),
    tab(TAB.DRAW),
    isGM && tab(TAB.FIGHT),
    tab(TAB.MORE),
  ].filter(Boolean);
}

const isMoment = (id) => id === TAB.TOKEN || id === TAB.TURN;

export const startFolder = () => ({ open: TAB.PLAY, back: TAB.PLAY, fresh: null });

/**
 * `pick`: the user opened a tab. `moment`: the moment tab changed, to `id` or to none.
 * `back` is the tab to open again when the moment ends. `fresh` is a moment tab not yet opened by the user.
 */
export function folderStep(state, event) {
  if (event.type === 'pick') {
    return {
      open: event.id,
      back: isMoment(event.id) ? state.back : event.id,
      fresh: state.fresh === event.id ? null : state.fresh,
    };
  }
  if (event.id === null) {
    if (!isMoment(state.open) && state.fresh === null) return state;
    return { open: isMoment(state.open) ? state.back : state.open, back: state.back, fresh: null };
  }
  return { open: event.id, back: isMoment(state.open) ? state.back : state.open, fresh: event.id };
}
