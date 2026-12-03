/**
 * The shell's first-run surface: one row of chips that
 * tick themselves from room state, each chip a live CTA.
 *
 * Replaces the transient "you are the GM" toast at the end of setup,
 * which was the only confirmation a GM got, and carries the invite link
 * that lived nowhere in the funnel.
 *
 * Deliberately one row. The first shape was a four-row list carrying a
 * hint sentence and a separate button per row - about a quarter of the
 * shell height, sat on top of the map. A first-run aid that costs that
 * much screen is the density problem it exists to answer. The hints
 * survive as each chip's tooltip.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal,
  settingsSignal,
} from '../state/signals.js';
import { TABS } from '../utils/constants.js';
import { NEXT_STEP_KEYS } from './next-steps.js';
import { nextStepsView } from './next-steps-view.js';
import { useCampaignStatus } from './use-campaign-status.js';
import { sendPlainChatMessage } from './chat-send.js';
import {
  dismissNextSteps, hasAskedGm, markAskedGm,
} from './next-steps-session.js';
import { showInvitePlayerModal } from './InvitePlayerModal.jsx';
import { CheckIcon } from './icons/index.jsx';

function runKey(ui, step) {
  const key = step.key;
  if (key === NEXT_STEP_KEYS.MAP) return ui.openMapsPanel?.();
  if (key === NEXT_STEP_KEYS.INVITE) return showInvitePlayerModal(ui);
  if (key === NEXT_STEP_KEYS.TOKEN) return ui.beginTokenPlacement?.();
  if (key === NEXT_STEP_KEYS.COMBAT) return ui.rollInitiative?.();
  // Claiming happens on the sheet, so send the player to the roster to
  // pick one; creating is the wizard.
  if (step.action === 'claim') return ui.switchTab?.(TABS.PARTY);
  return ui.showCharacterWizard?.();
}

// A blocked step runs the step it is waiting on. Arming token
// placement with no map, or rolling initiative with no tokens, are the
// two dead ends this row used to hand a brand-new GM.
function runStep(ui, step) {
  return runKey(ui, step.blockedBy ? { key: step.blockedBy } : step);
}

const ASK_GM_MESSAGE = 'Could you set up a campaign in this room so we can play?';

// One request per session: the GM reads it in chat, and a second one
// would only nag. It is a plain line, whatever the composer is set to.
function AskGmButton({ ui, userId }) {
  const roomId = ui.widgetManager?.roomId ?? null;
  const asked = hasAskedGm(userId, roomId);
  const [sending, setSending] = useState(false);
  const ask = async () => {
    if (asked || sending) return;
    setSending(true);
    try {
      if ((await sendPlainChatMessage(ui, ASK_GM_MESSAGE)) === true) markAskedGm(userId, roomId);
    } finally {
      setSending(false);
    }
  };
  return h('button', {
    type: 'button', class: 'dbt dbt--sm', disabled: asked || sending, onClick: ask,
  }, asked ? 'Asked the GM' : 'Ask the GM');
}

function DismissButton({ onClick }) {
  return h('button', {
    type: 'button', class: 'standalone-link-btn next-steps__dismiss',
    'aria-label': 'Dismiss the next-steps checklist',
    onClick,
  }, 'Dismiss');
}

export function NextSteps({ ui, show = true, campaignStatus = undefined }) {
  const myUserId = ui.widgetManager?.userId ?? null;
  // Subscribe to every collection a step reads, so a step ticks the
  // moment the room state that completes it lands.
  mapsSignal.value; tokensSignal.value; charactersSignal.value;
  initiativeSignal.value; roomMembersSignal.value; settingsSignal.value;

  const isGM = ui.state?.isGM?.() === true;
  // The arrival queue already asked the server; a lone row asks for itself.
  const ownStatus = useCampaignStatus(ui, campaignStatus === undefined);
  const status = campaignStatus ?? ownStatus;

  const view = nextStepsView({ ui, isGM, status, myUserId });
  if (!show || view.kind === 'none') return null;
  if (view.kind === 'note') {
    return h('section', { class: 'next-steps', 'aria-label': 'Room status' }, [
      h('span', { class: 'next-steps__note' }, 'No campaign in this room yet. Chat works as normal.'),
      h(AskGmButton, { ui, userId: myUserId }),
      h(DismissButton, { onClick: () => dismissNextSteps(myUserId) }),
    ]);
  }
  const { steps } = view;

  return h('section', {
    class: 'next-steps', 'aria-labelledby': 'next-steps-title', 'data-tour': 'next-steps',
  }, [
    h('h2', { id: 'next-steps-title', class: 'next-steps__title' }, 'Next steps'),
    ...steps.map((step) => h('button', {
      key: step.key,
      type: 'button',
      class: 'dbt dbt--sm next-steps__chip',
      'data-step': step.key,
      'data-done': String(step.done),
      'data-blocked': String(!!step.blockedBy),
      // Done steps stay in place so progress reads, but say so rather
      // than inviting the click again. A blocked step says what it is
      // waiting for, in its name as well as its tooltip, so the row
      // reads without hovering.
      'aria-label': step.done
        ? `${step.label} (done)`
        : step.blockedBy ? `${step.label} - ${step.hint}` : step.label,
      title: step.hint,
      onClick: () => runStep(ui, step),
    }, [
      step.done && h('span', { class: 'next-steps__mark', 'aria-hidden': 'true' }, h(CheckIcon, {})),
      h('span', { class: 'next-steps__label' }, step.label),
    ])),
    h(DismissButton, { onClick: () => dismissNextSteps(myUserId) }),
  ]);
}
