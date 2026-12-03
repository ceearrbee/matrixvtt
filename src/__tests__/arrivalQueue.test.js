import { describe, it, expect } from 'vitest';
import { ARRIVAL, pickArrival } from '../ui/arrival-queue.js';

const none = {
  inviteOpen: false, privacy: false, nextSteps: false, nextStepsStarted: false, tour: false,
};
const pick = (over) => pickArrival({ ...none, ...over });

describe('pickArrival', () => {
  it('shows nothing when nothing is pending', () => {
    expect(pick({})).toBeNull();
  });

  it('puts the setup invite modal ahead of everything', () => {
    expect(pick({ inviteOpen: true, privacy: true, nextSteps: true, tour: true })).toBe(ARRIVAL.INVITE);
  });

  it('puts the privacy notice ahead of Next steps and the tour offer', () => {
    expect(pick({ privacy: true, nextSteps: true, tour: true })).toBe(ARRIVAL.PRIVACY);
  });

  it('puts Next steps ahead of the tour offer while no chip is done', () => {
    expect(pick({ nextSteps: true, tour: true })).toBe(ARRIVAL.NEXT_STEPS);
  });

  it('offers the tour once Next steps is dismissed or complete', () => {
    expect(pick({ tour: true })).toBe(ARRIVAL.TOUR);
  });

  it('hands the slot to the tour offer once the first Next steps chip is done', () => {
    expect(pick({ nextSteps: true, nextStepsStarted: true, tour: true })).toBe(ARRIVAL.TOUR);
  });

  it('gives Next steps the slot back after the tour offer is answered', () => {
    expect(pick({ nextSteps: true, nextStepsStarted: true, tour: false })).toBe(ARRIVAL.NEXT_STEPS);
  });

  it('never returns more than one surface', () => {
    const flags = [true, false];
    for (const inviteOpen of flags) for (const privacy of flags) for (const nextSteps of flags)
      for (const nextStepsStarted of flags) for (const tour of flags) {
        const got = pick({ inviteOpen, privacy, nextSteps, nextStepsStarted, tour });
        expect(Object.values(ARRIVAL).includes(got) || got === null).toBe(true);
      }
  });
});
