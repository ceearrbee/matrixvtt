/** The front edge: a player's place, or the GM's standing screen. */
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { charactersSignal, npcsSignal, tokensSignal, settingsSignal } from '../../state/signals.js';
import { selectedTokenSignal, selectedCharacterIdSignal, selectedNPCIdSignal } from '../../state/ui-signals.js';
import { SheetCard } from './SheetCard.jsx';
import { Hand } from './Hand.jsx';
import { DiceTray } from './DiceTray.jsx';
import { TurnMarker } from './TurnMarker.jsx';
import { PhoneLine } from './PhoneLine.jsx';
import { GmScreen } from './GmScreen.jsx';
import { PickCharacter } from './PickCharacter.jsx';
import { roomHasCampaign } from '../next-steps.js';
import { isAreaLocked } from '../guides/guide-view.js';
import { isPicking, seatEntity, seatSections, seatToken } from './seat.js';
import './seat.css';
import './hand.css';

/**
 * @param {{ ui: any, lower?: { low: boolean, onToggle: () => void } | null, phone?: boolean,
 *   watching?: boolean, onWatching?: (watching: boolean) => void }} props
 *   `lower` is null while no map could grow. `watching` is kept by the shell, which offers the tour to a watcher.
 */
export function Seat({ ui, lower = null, phone = false, watching = false, onWatching = () => {} }) {
  charactersSignal.value; npcsSignal.value; tokensSignal.value; settingsSignal.value;
  selectedTokenSignal.value; selectedCharacterIdSignal.value; selectedNPCIdSignal.value;
  const entity = seatEntity(ui.state);
  const picking = isPicking(ui.state, entity, watching);
  const place = useRef(/** @type {HTMLElement | null} */ (null));
  const wasPicking = useRef(/** @type {boolean | null} */ (null));
  // The control that was pressed is gone, so focus goes to what replaced it. The new sheet takes it
  // after a pick (the phone hides that sheet, so its hand does), Choose a character after Just watch,
  // and the first card after Choose a character. A player typing elsewhere keeps the focus.
  useEffect(() => {
    const active = document.activeElement;
    const focusLost = !active || active === document.body || !!place.current?.contains(active);
    const was = wasPicking.current;
    wasPicking.current = picking;
    if (was === null || !focusLost) return;
    if (was && entity) {
      const phoneTarget = place.current?.querySelector('.hand-card') ?? place.current?.querySelector('.phone-line__track');
      (phone ? phoneTarget : place.current?.querySelector('.sheet-card__name'))?.focus();
    } else if (was && !picking) {
      place.current?.querySelector('.sheet-card--empty button')?.focus();
    } else if (!was && picking) {
      place.current?.querySelector('.pick-card')?.focus();
    }
  }, [picking, entity?.id]);
  const { pools } = seatSections(ui.state.settings?.systemConfig, entity);
  const locked = { dice: isAreaLocked(ui, 'dice'), sheet: isAreaLocked(ui, 'sheet'), combat: isAreaLocked(ui, 'combat') };
  const side = h('div', { class: 'seat__side', key: 'side' }, [
    !locked.dice && h(DiceTray, { ui, entity, phone, low: lower?.low === true, color: seatToken(ui.state, entity)?.color, key: 'dice' }),
    !locked.combat && h(TurnMarker, { ui, entity, pools: entity ? pools : [], key: 'turn' }),
  ]);
  if (ui.state.isGM()) return h(GmScreen, { ui, entity, side, lower });

  // Without a campaign there is no list to choose from.
  const sheet = [
    h(SheetCard, { ui, entity, onChoose: roomHasCampaign(ui.state) ? () => onWatching(false) : undefined, key: `sheet-${entity?.id}` }),
    h(Hand, { ui, entity, lower, key: `hand-${entity?.id}` }),
  ];
  // Picking stays open under a sheet lock, since a check needs a character.
  const parts = picking ? [h(PickCharacter, { ui, onWatch: () => onWatching(true), key: 'pick' })] : locked.sheet ? [] : sheet;

  return h('div', { class: 'seat', role: 'region', 'aria-label': 'Your place', ref: place }, [
    phone && entity && !locked.sheet && h(PhoneLine, { ui, entity, lower, key: 'line' }),
    ...parts,
    side,
  ]);
}
