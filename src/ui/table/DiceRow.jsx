/** The front of the desk: the dice at one end, the turn at the other. */
import { h } from 'preact';
import { charactersSignal, npcsSignal, settingsSignal, tokensSignal } from '../../state/signals.js';
import { selectedCharacterIdSignal, selectedNPCIdSignal, selectedTokenSignal, diceColorSignal } from '../../state/ui-signals.js';
import { isAreaLocked } from '../guides/guide-view.js';
import { OpenRequest } from '../ask/RequestCard.jsx';
import { DiceTray } from './DiceTray.jsx';
import { TurnMarker } from './TurnMarker.jsx';
import { seatEntity, seatSections, seatToken } from './seat.js';
import './dice-row.css';

/** `canStart` puts Start combat where the turn's button lies during a fight. A phone shows `dice` and `turn` apart. */
export function DiceRow({ ui, canStart = false, dice = true, turn = true }) {
  charactersSignal.value; npcsSignal.value; tokensSignal.value; settingsSignal.value;
  selectedTokenSignal.value; selectedCharacterIdSignal.value; selectedNPCIdSignal.value;
  const entity = seatEntity(ui.state);
  const pools = entity ? seatSections(ui.state.settings?.systemConfig, entity).pools : [];
  return h('div', { class: 'dice-row' }, [
    dice && !isAreaLocked(ui, 'dice') && h(DiceTray, { ui, entity, color: diceColorSignal.value ?? seatToken(ui.state, entity)?.color, key: 'dice' }),
    h(OpenRequest, { ui, key: 'request' }),
    turn && !isAreaLocked(ui, 'combat') && h(TurnMarker, { ui, entity, pools, canStart, key: 'turn' }),
  ]);
}
