/**
 * Whether this room has a campaign, as a positive answer. Empty local
 * settings are not enough, since a failed snapshot fetch leaves a real
 * campaign looking empty. When local settings are empty the server is
 * asked, and a failed ask is repeated until it answers.
 */
import { useEffect, useState } from 'preact/hooks';
import { probeRoomSnapshotState } from '../utils/room-snapshot-probe.js';
import { roomHasCampaign, campaignStatusFor } from './next-steps.js';

const RETRY_MS = 10000;

/**
 * @param {any} ui
 * @param {boolean} [enabled] false skips the server probe (the caller will not use the answer)
 */
export function useCampaignStatus(ui, enabled = true) {
  const local = roomHasCampaign(ui.state);
  const [snapshot, setSnapshot] = useState(/** @type {'present' | 'absent' | 'unknown'} */ ('unknown'));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const api = ui.widgetManager?.getApi?.();
    if (local || !enabled || !api) return undefined;
    let alive = true;
    let retry;
    probeRoomSnapshotState(api).then((state) => {
      if (!alive) return;
      setSnapshot(state);
      if (state === 'unknown') retry = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
    });
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [local, enabled, attempt]);

  return campaignStatusFor({ local, snapshot });
}
