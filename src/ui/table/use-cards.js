/** Pressing a card: why it is held back, and the second press that plays it anyway. */
import { useRef, useState } from 'preact/hooks';
import { initiativeSignal } from '../../state/signals.js';
import { ErrorType, VTTError, showErrorNotification } from '../../utils/errorHandling.js';
import { cardTurn, cardUsesLeft, sunkReason } from './cards.js';
import { playCard } from './play-card.js';
import { seatToken } from './seat.js';

/** `token` is given where several tokens share the sheet. */
export function useCards(ui, entity, token = seatToken(ui.state, entity)) {
  const [askedId, setAskedId] = useState(/** @type {string | null} */ (null));
  const turn = cardTurn(initiativeSignal.value, token);
  const reasonOf = (card) => sunkReason(ui.state.settings?.systemConfig, card, turn, token?.conditions);
  // A card playing (it posts to chat) ignores a second press until it has finished.
  const playing = useRef(/** @type {Set<string>} */ (new Set()));
  const press = async (card) => {
    const reason = reasonOf(card);
    if (reason && askedId !== card.id) return setAskedId(card.id);
    if (playing.current.has(card.id)) return;
    setAskedId(null);
    playing.current.add(card.id);
    try {
      await playCard(ui, entity, card, { token, inFight: !!turn, anyway: !!reason });
    } catch (e) {
      showErrorNotification(e instanceof VTTError ? e : new VTTError(ErrorType.STATE_WRITE, `Could not play ${card.name}`, e));
    } finally {
      playing.current.delete(card.id);
    }
  };
  const leftOf = (card) => cardUsesLeft(card, turn);
  return { askedId, reasonOf, leftOf, press, forget: () => setAskedId(null) };
}
