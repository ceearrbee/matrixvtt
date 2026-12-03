/**
 * The first thing a GM sees in a room with no campaign. The room is
 * plain chat until setup runs, so the card says that and carries the
 * one action that changes it.
 */
import { h } from 'preact';
import { settingsSignal } from '../state/signals.js';
import { needsCampaignSetup } from './next-steps.js';
import { useCampaignStatus } from './use-campaign-status.js';

export function SetupCard({ ui }) {
  // Subscribe so the card leaves as soon as setup writes the settings.
  settingsSignal.value;

  const isGM = ui.state?.isGM?.() === true;
  const status = useCampaignStatus(ui, isGM);
  if (!needsCampaignSetup({ isGM, status })) return null;

  return h('section', { class: 'setup-card', 'aria-labelledby': 'setup-card-title' }, [
    h('h2', { id: 'setup-card-title', class: 'setup-card__title' }, 'You run this room'),
    h('p', { class: 'setup-card__text' },
      'This room is plain chat until you set up a campaign. Setup asks for a game system, ' +
      'then gives you an empty table where you add maps, characters and players.'),
    h('button', {
      type: 'button', class: 'dbt btn-primary',
      onClick: () => ui.showFirstTimeSetup?.(),
    }, 'Set up a campaign'),
  ]);
}
