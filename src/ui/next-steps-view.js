/**
 * What the Next steps row would render for this user right now: nothing,
 * the plain-chat note, or the checklist. Pure, so the arrival queue can
 * ask the same question the row answers.
 */
import {
  nextStepsFor, CAMPAIGN_STATUS, needsCampaignSetup,
} from './next-steps.js';
import { isNextStepsDismissed } from './next-steps-session.js';

const HIDDEN = Object.freeze({ kind: 'none', steps: Object.freeze([]) });

/**
 * @param {{ ui: any, isGM: boolean, status: string, myUserId: string | null }} args
 * @returns {{ kind: 'none' | 'note' | 'steps', steps: readonly any[] }}
 */
export function nextStepsView({ ui, isGM, status, myUserId }) {
  if (isNextStepsDismissed(myUserId)) return HIDDEN;
  if (ui.state?.initiative?.active === true) return HIDDEN;
  // Until the server confirms a room is empty, say nothing about it.
  if (status === CAMPAIGN_STATUS.PENDING) return HIDDEN;
  // The setup card owns the GM case; a checklist beside it would repeat it.
  if (needsCampaignSetup({ isGM, status })) return HIDDEN;
  if (status === CAMPAIGN_STATUS.NONE) return { kind: 'note', steps: [] };

  const steps = nextStepsFor({
    isGM,
    memberCount: ui.state?.roomMembers?.length ?? 0,
    maps: ui.state?.maps,
    tokens: ui.state?.tokens,
    characters: ui.state?.characters,
    initiative: ui.state?.initiative,
    myUserId,
  });
  if (steps.every((s) => s.done)) return HIDDEN;
  return { kind: 'steps', steps };
}
