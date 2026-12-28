import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal,
  settingsSignal,
} from '../state/signals.js';
import { pickArrival, setupInviteOpenSignal } from './arrival-queue.js';
import { nextStepsView } from './next-steps-view.js';
import { useCampaignStatus } from './use-campaign-status.js';
import { useReadableNoticeSeen } from './RoomReadableNotice.jsx';
import { useRecap } from './recap/recap.js';
import { useTourSeen } from './tour/TourOffer.jsx';
import { tourOfferOwed } from './tour/tour-state.js';

/**
 * Which arrival surface owns the slot above the map right now, as an
 * ARRIVAL value or null. The slot and anything that must wait for it ask
 * the same question here. `checklist` false leaves out Next steps, for a
 * shell that has its own. `tour` and `recap` false hold those back.
 */
export function useArrivalSlot(ui, { checklist = true, tour = true, recap = true } = {}) {
  const userId = ui.widgetManager?.userId ?? null;
  // The same collections the Next steps row reads, so a chip that ticks
  // here also moves the slot.
  mapsSignal.value; tokensSignal.value; charactersSignal.value;
  initiativeSignal.value; roomMembersSignal.value; settingsSignal.value;

  const isGM = ui.state?.isGM?.() === true;
  const status = useCampaignStatus(ui);
  const [privacySeen] = useReadableNoticeSeen(ui);
  const { unread } = useRecap(ui);
  const [tourSeen] = useTourSeen(userId);
  const view = nextStepsView({ ui, isGM, status, myUserId: userId });

  const active = pickArrival({
    inviteOpen: setupInviteOpenSignal.value,
    privacy: privacySeen !== '1',
    recap: recap && unread,
    nextSteps: view.kind === 'note' || (checklist && view.kind === 'steps'),
    nextStepsStarted: view.steps.some((s) => s.done),
    tour: tour && tourOfferOwed({ ui, seen: tourSeen }),
  });
  return { active, status };
}
