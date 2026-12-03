
import { h, render } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { relativeDate } from './app-log.js';
import { KickIcon, TrashIcon } from '../ui/icons/index.jsx';
import { isPublicJoinRule } from '../utils/room-access.js';
import { rulesetDisplayName } from '../state/rulesets.js';

// Said in words, not only styled: MatrixVTT cannot open an encrypted
// room, and anyone who joins a public room can read it.
function AccessLabel({ access }) {
  if (access?.encrypted) {
    return h('span', { class: 'room-access room-access--blocked' }, 'Encrypted: MatrixVTT cannot open it');
  }
  if (isPublicJoinRule(access?.joinRule)) {
    return h('span', { class: 'room-access' }, 'Public room');
  }
  return null;
}

// A card action opens a modal after a network lookup. The ref blocks a
// second click before the re-render disables the button. A rejected action
// goes to `onError` so the user sees why nothing opened.
export function useOpening(action, onError) {
  const [opening, setOpening] = useState(false);
  const inFlight = useRef(false);
  const run = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setOpening(true);
    try {
      await action();
    } catch (err) {
      onError?.(err);
    } finally {
      inFlight.current = false;
      setOpening(false);
    }
  };
  return { opening, run };
}

function InviteCard({ invite, onAccept, onDecline }) {
  return h('div', { class: 'room-card' }, [
    h('div', { class: 'room-card-info' }, [
      h('div', { class: 'room-name' }, invite.name),
      h('div', { class: 'room-meta' }, [
        'Invited',
        invite.inviter ? ` by ${invite.inviter}` : null,
        ' · ',
        h('strong', null, 'Action required'),
      ]),
    ]),
    h('div', { style: 'display: flex; gap: var(--space-sm);' }, [
      h('button', { class: 'dbt btn-primary invite-accept', onClick: onAccept }, 'Accept'),
      h('button', {
        class: 'dbt invite-decline',
        title: 'Decline invite',
        'aria-label': `Decline invite to ${invite.name}`,
        onClick: onDecline,
      }, h('span', { 'aria-hidden': 'true' }, '✕')),
    ]),
  ]);
}

function RecentSessionCard({ session, onResume, onRemove, onError }) {
  const { opening, run: resume } = useOpening(onResume, onError);
  return h('div', { class: 'session-card', 'data-room-id': session.roomId }, [
    h('div', { class: 'session-card-info' }, [
      h('div', { class: 'session-name' }, session.roomName || session.roomId),
      h('div', { class: 'session-meta' },
        `${session.displayName || session.userId} · ${relativeDate(session.lastUsed)}`),
      h(AccessLabel, { access: session.access }),
    ]),
    h('div', { class: 'session-card-actions' }, [
      !session.access?.encrypted && h('button', {
        type: 'button',
        class: 'dbt btn-primary recent-resume',
        disabled: opening,
        onClick: (e) => { e.preventDefault(); e.stopPropagation(); resume(); },
      }, opening ? 'Opening…' : 'Resume'),
      h('button', {
        type: 'button',
        class: 'dbt session-remove',
        title: 'Remove from this browser',
        'aria-label': `Remove ${session.roomName || session.roomId} from this browser`,
        onClick: (e) => { e.preventDefault(); e.stopPropagation(); onRemove(); },
      }, h('span', { 'aria-hidden': 'true' }, h(TrashIcon, {}))),
    ]),
  ]);
}

function ActiveSessionCard({ room, onJoin, onLeave, onError }) {
  const { opening, run: join } = useOpening(onJoin, onError);
  const system = rulesetDisplayName(room.vttState?.system);
  const campaignName = room.vttState?.name || room.name;
  return h('div', { class: 'room-card' }, [
    h('div', { class: 'room-card-info' }, [
      h('div', { class: 'room-name' }, campaignName),
      h('div', { class: 'room-meta' }, `${room.name} · ${system}`),
      h(AccessLabel, { access: room.access }),
    ]),
    h('div', { style: 'display: flex; gap: var(--space-sm);' }, [
      !room.access?.encrypted && h('button', {
        type: 'button',
        class: 'dbt btn-primary room-join',
        disabled: opening,
        onClick: (e) => { e.preventDefault(); e.stopPropagation(); join(); },
      }, opening ? 'Opening…' : 'Join'),
      h('button', {
        type: 'button',
        class: 'dbt room-leave',
        title: 'Leave this Matrix room',
        'aria-label': `Leave ${campaignName}`,
        onClick: (e) => { e.preventDefault(); e.stopPropagation(); onLeave(); },
      }, h('span', { 'aria-hidden': 'true' }, h(KickIcon, {}))),
    ]),
  ]);
}

export function renderInviteList(container, invites, handlers) {
  render(
    h('div', null, invites.map((inv) => h(InviteCard, {
      key: inv.roomId,
      invite: inv,
      onAccept: () => handlers.accept(inv),
      onDecline: () => handlers.decline(inv),
    }))),
    container,
  );
}

export function renderRecentList(container, sessions, handlers) {
  render(
    h('div', null, sessions.map((s) => h(RecentSessionCard, {
      key: `${s.userId}::${s.roomId}`,
      session: s,
      onResume: () => handlers.resume(s),
      onRemove: () => handlers.remove(s),
      onError: handlers.error,
    }))),
    container,
  );
}

export function renderActiveList(container, rooms, handlers) {
  render(
    h('div', null, rooms.map((r) => h(ActiveSessionCard, {
      key: r.id,
      room: r,
      onJoin: () => handlers.join(r),
      onLeave: () => handlers.leave(r),
      onError: handlers.error,
    }))),
    container,
  );
}
