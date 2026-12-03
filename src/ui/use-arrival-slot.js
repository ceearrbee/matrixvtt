import {
  mapsSignal, tokensSignal, charactersSignal, initiativeSignal, roomMembersSignal,
  settingsSignal,
} from '../state/signals.js';
import { pickArrival, setupInviteOpenSignal } from './arrival-queue.js';
import { nextStepsView } from './next-steps-view.js';
import { useCampaignStatus } from './use-campaign-status.js';
import { useReadableNoticeSeen } from './RoomReadableNotice.jsx';
import { useTourSeen } from './tour/TourOffer.jsx';
import { tourOfferOwed } from './tour/tour-state.js';

/**
 * Which arrival surface owns the slot above the map right now, as an
 * ARRIVAL value or null. The slot and anything that must wait for it ask
 * the same question here.
 */
export function useArrivalSlot(ui) {
  const userId = ui.widgetManager?.userId ?? null;
  // The same collections the Next steps row reads, so a chip that ticks
  // here also moves the slot.
  mapsSignal.value; tokensSignal.value; charactersSignal.value;
  initiativeSignal.value; roomMembersSignal.value; settingsSignal.value;

  const isGM = ui.state?.isGM?.() === true;
  const status = useCampaignStatus(ui);
  const [privacySeen] = useReadableNoticeSeen(ui);
  const [tourSeen] = useTourSeen(userId);
  const view = nextStepsView({ ui, isGM, status, myUserId: userId });

  const active = pickArrival({
    inviteOpen: setupInviteOpenSignal.value,
    privacy: privacySeen !== '1',
    nextSteps: view.kind !== 'none',
    nextStepsStarted: view.steps.some((s) => s.done),
    tour: tourOfferOwed({ ui, seen: tourSeen }),
  });
  return { active, status };
}
