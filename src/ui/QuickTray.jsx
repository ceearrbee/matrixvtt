
import { h } from 'preact';
import { initiativeSignal } from '../state/signals.js';
import { PlayIcon } from './icons/index.jsx';
import { bannerOwnsTurnControls } from './combat/your-turn.js';

/**
 * The two actions a player reaches for mid-turn. Speaking mode is not
 * one of them - the composer's Say / Describe / OOC pills are the one
 * place it changes, and the slash commands are the keyboard path.
 *
 * @param {{ ui: any }} props
 */
export function QuickTray({ ui }) {
  // Subscribe so the turn button rerenders on combat start / end.
  const init = initiativeSignal.value;
  const combatActive = !!init?.active;
  const isGM = typeof ui?.state?.isGM === 'function' ? ui.state.isGM() : false;
  const myTurn = typeof ui?._isMyCombatTurn === 'function' ? ui._isMyCombatTurn() : false;
  // GMs end turns from CombatInitiativeStrip or CombatTab; QuickTray keeps End turn for active players.
  const canEndTurn = combatActive && !isGM && myTurn && !bannerOwnsTurnControls(ui?.state, init);
  const check = ui.state?.settings?.systemConfig?.dice?.check;
  return h('div', {
    class: 'quick-tray',
    role: 'toolbar',
    'aria-label': 'Quick actions',
    'data-quick-tray': '',
  }, [
    check && h('button', {
      key: 'check',
      type: 'button',
      class: 'quick-tray__btn',
      'data-quick': 'check',
      title: `Roll ${check}`,
      'aria-label': `Roll ${check}`,
      onClick: () => ui.rollDice?.(check),
    }, check),
    // Absent, not disabled, outside combat - the same call the phone
    // composer makes. A table that has never rolled initiative should
    // not carry a dead control for the life of the campaign.
    canEndTurn && h('button', {
      key: 'n',
      type: 'button',
      class: 'quick-tray__btn',
      'data-quick': 'next-turn',
      title: 'End turn',
      'aria-label': 'End turn',
      onClick: () => ui.nextTurn?.(),
    }, h(PlayIcon, {})),
  ]);
}
