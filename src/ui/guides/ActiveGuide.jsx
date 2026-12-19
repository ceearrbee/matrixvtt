/** The card of whichever guide is on for this user, or nothing. Mounted beside the floating docs in both looks. */
import { h } from 'preact';
import { GuideCard } from './GuideCard.jsx';
import { runningFor } from './guide-view.js';

export function ActiveGuide({ ui }) {
  const running = runningFor(ui);
  return running ? h(GuideCard, { ui, guide: running.guide, position: running.position }) : null;
}
