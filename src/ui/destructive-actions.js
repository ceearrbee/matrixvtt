/**
 * Guardrails for the irreversible / socially-sensitive actions in the
 * header: kicking or banning a member, or making them a GM. Each routes through a confirm
 * before the action fires, so a single mis-click can't eject a player
 * mid-session. Low-risk toggles stay one-click and do not belong here.
 * (Leaving the room confirms inside session.leaveRoom, the funnel for
 * every LEAVE_ROOM dispatch.)
 *
 * Pure wiring over `confirmAsync` (Preact modal with busy + error state);
 * extracted from Header.jsx so the guard logic is testable without a DOM.
 */
import { confirmAsync } from './confirm-dialogs.jsx';

export function confirmKick(ui, userId, displayName) {
  const who = displayName || userId;
  return confirmAsync(
    `Remove ${who} from this room? They can rejoin if the room is public.`,
    () => ui.kickUser?.(userId),
    { title: 'Kick from room', confirmText: 'Kick', busyText: 'Kicking…', confirmClass: 'dbt--danger', id: 'confirm-kick' },
  );
}

export function confirmBan(ui, userId, displayName) {
  const who = displayName || userId;
  return confirmAsync(
    `Ban ${who}? They are removed now and cannot rejoin until you unban them.`,
    () => ui.banUser?.(userId),
    { title: 'Ban from room', confirmText: 'Ban', busyText: 'Banning…', confirmClass: 'dbt--danger', id: 'confirm-ban' },
  );
}

export function confirmMakeGm(ui, userId, displayName) {
  const who = displayName || userId;
  return confirmAsync(
    `Make ${who} a GM? They will see hidden tokens, GM notes and GM rolls, and can change the whole campaign. Only another Matrix app can undo this.`,
    () => ui.widgetManager.setRoomPowerLevels([userId]),
    { title: 'Make GM', confirmText: 'Make GM', busyText: 'Saving…', id: 'confirm-make-gm' },
  );
}
