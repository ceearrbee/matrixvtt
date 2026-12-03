// The sync banner shows a live countdown but tells screen readers only when its situation changes.
import { describe, it, expect, beforeEach } from 'vitest';
import { updateSyncBanner } from '../ui/sync/sync-banner.js';
import { queueCountSignal } from '../state/ui-signals.js';

function makeUi(seconds) {
  return { _rateLimitSeconds: seconds, _rateLimitInterval: 1, _updateSyncBanner() {} };
}

function status() {
  return document.querySelector('#rate-limit-banner [role="status"]');
}

beforeEach(() => {
  queueCountSignal.value = 0;
  updateSyncBanner(makeUi(0));
});

describe('sync banner announcements', () => {
  it('announces a rate limit once while the countdown ticks', () => {
    const ui = makeUi(5);
    updateSyncBanner(ui);
    const first = status().textContent;
    expect(first).toBe('The server asked us to slow down. Your changes will send shortly.');
    ui._rateLimitSeconds = 4;
    updateSyncBanner(ui);
    expect(document.getElementById('rate-limit-banner').textContent).toContain('4s');
    expect(status().textContent).toBe(first);
    expect(document.getElementById('rate-limit-banner').getAttribute('aria-live')).toBeNull();
  });

  it('announces again when the banner moves from waiting to sending', () => {
    queueCountSignal.value = 2;
    const ui = makeUi(3);
    updateSyncBanner(ui);
    ui._rateLimitSeconds = 0;
    updateSyncBanner(ui);
    expect(status().textContent).toBe('Sending your queued changes.');
  });
});
