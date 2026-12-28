/**
 * Shown after a join request is sent. The GM answers a knock by inviting
 * the player, and an invite arrives through the same invite watch the
 * campaigns page uses, so this view watches it too and offers the join
 * the moment the invite for this room shows up. A refusal arrives as the
 * player's own membership going back to `leave`, which no invite reports.
 */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { startInvitePolling } from './discovery/invite-polling.js';
import { clearKnockedRoom } from './pending-invite.js';
import { enterRoom } from './session.js';
import { isRoomId } from '../utils/matrix-ids.js';

const RETRY_MS = 10000;

// A readable name, else the alias the player typed, else plain words.
function roomLabel({ name, target }) {
  if (name && !isRoomId(name)) return `"${name}"`;
  if (target?.startsWith('#')) return `"${target}"`;
  return 'this campaign';
}

/** @param {{ app: any, knock: { roomId: string, name: string, target: string, via?: string[] } }} props */
export function KnockWaiting({ app, knock }) {
  const [letIn, setLetIn] = useState(false);
  const [refused, setRefused] = useState(false);
  const label = roomLabel(knock);

  useEffect(() => {
    const client = app.auth.client;
    let alive = true;
    let retry;
    // The invite watch only reports invites that arrive after it starts,
    // so the current list is read once up front and again after a failure.
    const check = async () => {
      clearTimeout(retry);
      try {
        const invites = await client.getInvitedRooms();
        if (alive && invites.some((inv) => inv.roomId === knock.roomId)) setLetIn(true);
      } catch {
        if (alive) retry = setTimeout(check, RETRY_MS);
      }
    };
    startInvitePolling(app, client, (invites) => {
      if (alive && invites.some((inv) => inv.roomId === knock.roomId)) setLetIn(true);
    });
    // Abort only this watch: the campaigns page starts its own on the way back.
    const mine = app.inviteAbort;
    check();
    return () => {
      alive = false;
      clearTimeout(retry);
      mine?.abort();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let next;
    const look = async () => {
      const membership = await app.auth.client.getOwnMembership(knock.roomId);
      if (!alive) return;
      if (membership === 'leave') setRefused(true);
      else next = setTimeout(look, RETRY_MS);
    };
    look();
    return () => { alive = false; clearTimeout(next); };
  }, []);

  if (refused && !letIn) {
    return h('div', { class: 'discovery-card knock-waiting', role: 'status' }, [
      h('h2', { class: 'section-heading' }, 'The GM did not let you in'),
      h('p', null, `Your request to join ${label} was turned down. Talk to your GM if you think that was a mistake.`),
      h('div', { class: 'form-actions' }, [
        h('button', {
          type: 'button', class: 'dbt', onClick: () => { clearKnockedRoom(); app.showScreen('discovery'); },
        }, 'Back to campaigns'),
        h('button', {
          type: 'button', class: 'dbt btn-primary',
          // The campaigns page shows the outcome when the player closes the request window.
          onClick: () => { app.showScreen('discovery'); enterRoom(app, knock.target, knock.name, false, knock.via); },
        }, 'Ask again'),
      ]),
    ]);
  }

  return h('div', { class: 'discovery-card knock-waiting', role: 'status' }, [
    h('h2', { class: 'section-heading' }, letIn ? 'The GM let you in' : 'Request sent'),
    letIn
      ? h('p', null, `You are invited to ${label}. Join to open it.`)
      : [
        h('p', null, `Your request to join ${label} was sent. The GM sees it and can let you in.`),
        h('p', { class: 'room-empty' },
          'When they do, the room shows up under Pending invites on the campaigns page. ' +
          'You can keep this page open and it will tell you.'),
      ],
    h('div', { class: 'form-actions' }, [
      h('button', {
        type: 'button', class: letIn ? 'dbt' : 'dbt btn-primary', onClick: () => app.showScreen('discovery'),
      }, 'Back to campaigns'),
      letIn && h('button', {
        type: 'button', class: 'dbt btn-primary',
        onClick: () => enterRoom(app, knock.roomId, knock.name),
      }, `Join ${label}`),
    ]),
  ]);
}
