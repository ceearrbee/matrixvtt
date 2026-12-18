/**
 * The slot above the map for first-arrival surfaces. Asks the queue
 * which one owns it and mounts all of them, so each keeps its own state
 * and answers while the others wait.
 */
import { h, Fragment } from 'preact';
import { ARRIVAL } from './arrival-queue.js';
import { useArrivalSlot } from './use-arrival-slot.js';
import { RoomReadableNotice } from './RoomReadableNotice.jsx';
import { SetupCard } from './SetupCard.jsx';
import { NextSteps } from './NextSteps.jsx';
import { TourOffer } from './tour/TourOffer.jsx';

export function ArrivalSurfaces({ ui, checklist = true, tour = true }) {
  const { active, status } = useArrivalSlot(ui, { checklist, tour });

  return h(Fragment, null, [
    h(RoomReadableNotice, { ui, key: 'room-notice', show: active === ARRIVAL.PRIVACY }),
    h(SetupCard, { ui, key: 'setup-card' }),
    h(NextSteps, { ui, key: 'next-steps', show: active === ARRIVAL.NEXT_STEPS, campaignStatus: status }),
    h(TourOffer, { ui, key: 'tour-offer', show: active === ARRIVAL.TOUR }),
  ]);
}
