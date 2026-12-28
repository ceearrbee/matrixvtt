
import * as Y from 'yjs';
import { h } from 'preact';
import { useRef, useLayoutEffect } from 'preact/hooks';
import { EVENT_TYPES } from '../../utils/constants.js';
import { Modal } from '../../ui/Modal.jsx';
import { openModal } from '../../ui/modal-host.js';
import { enterRoom } from '../session.js';
import { describeNetworkError } from '../../utils/errorHandling.js';
import { CAMPAIGN_NOT_FOUND } from '../auth-errors.js';
import { memberDisplayName } from '../../ui/member-name.js';
import { rulesetDisplayName } from '../../state/rulesets.js';
import { isRoomId } from '../../utils/matrix-ids.js';
import {
  isRoomEncrypted, isPublicJoinRule, ENCRYPTED_ROOM_MESSAGE, PUBLIC_ROOM_NOTICE,
} from '../../utils/room-access.js';

const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

/**
 * Decode a com.matrixvtt.yjs.snapshot state event into a {characters,
 * npcs} projection. Post-Yjs migration, character / npc events no
 * longer live in /state as their own events - they're inside the
 * snapshot blob. Build a throwaway Y.Doc to read them without
 * mutating local state (the user isn't a member yet at preview time).
 */
function _entitiesFromSnapshot(stateArr) {
  const snap = stateArr
    .filter((e) => e.type === 'com.matrixvtt.yjs.snapshot'
      && e?.content?.data
      && typeof e.content.marker === 'number')
    .sort((a, b) => (b.content.marker ?? 0) - (a.content.marker ?? 0))[0];
  if (!snap) return { characters: [], npcs: [] };
  try {
    const bytes = Uint8Array.from(atob(snap.content.data), (c) => c.charCodeAt(0));
    const doc = new Y.Doc();
    Y.applyUpdate(doc, bytes, 'snapshot');
    const characters = [];
    for (const [id, c] of doc.getMap('characters').entries()) {
      characters.push({ id, name: c?.name || id });
    }
    const npcs = [];
    for (const [id, n] of doc.getMap('npcs').entries()) {
      npcs.push({ id, name: n?.name || id });
    }
    doc.destroy();
    return { characters, npcs };
  } catch {
    return { characters: [], npcs: [] };
  }
}

export async function previewRoom(client, idOrAlias, via = []) {
  let roomId = idOrAlias;
  if (idOrAlias.startsWith('#')) {
    try {
      roomId = await client.resolveRoomAlias(idOrAlias);
    } catch (err) {
      const code = err?.errcode || err?.data?.errcode;
      return {
        roomId: idOrAlias,
        name: idOrAlias,
        memberCount: 0,
        accessible: false,
        notFound: code === 'M_NOT_FOUND' || code === 'M_UNKNOWN',
        vtt: null,
        characters: [],
        npcs: [],
        joinRule: null,
        encrypted: false,
      };
    }
  }

  // Each endpoint can 403 ("not in room, and previews are disabled") when
  // the user isn't yet a member; fall back to empty results so the preview
  // can still render a "private room - join to see details" panel rather
  // than blowing up the whole flow.
  const [name, vttState, fullState, members] = await Promise.all([
    client.getRoomName(roomId, via),
    client.getVttState(roomId),
    client.getRoomState(roomId).catch(() => []),
    client.getRoomMembers(roomId).catch(() => []),
  ]);

  const stateArr = Array.isArray(fullState) ? fullState : [];
  const accessible = stateArr.length > 0;

  const isLive = (e) => e?.content && Object.keys(e.content).length > 0;
  // Yjs-routed types (CHARACTER / NPC) are no longer discrete state
  // events - read them from the room's snapshot. Fall back to legacy
  // state events for unmigrated rooms.
  const fromSnapshot = _entitiesFromSnapshot(stateArr);
  const legacyCharacters = stateArr
    .filter((e) => e.type === EVENT_TYPES.CHARACTER && isLive(e))
    .map((e) => ({ id: e.state_key, name: e.content.name || e.state_key }));
  const legacyNpcs = stateArr
    .filter((e) => e.type === EVENT_TYPES.NPC && isLive(e))
    .map((e) => ({ id: e.state_key, name: e.content.name || e.state_key }));
  const characters = fromSnapshot.characters.length > 0 ? fromSnapshot.characters : legacyCharacters;
  const npcs = fromSnapshot.npcs.length > 0 ? fromSnapshot.npcs : legacyNpcs;

  const joinRulesEvent = stateArr.find((e) => e.type === EVENT_TYPES.JOIN_RULES);
  const joinRule = joinRulesEvent?.content?.join_rule || null;

  const memberCount = members.length > 0
    ? members.length
    : stateArr.filter((e) => e.type === EVENT_TYPES.ROOM_MEMBER && e.content?.membership === 'join').length;

  const roomMembers = stateArr
    .filter((e) => e.type === EVENT_TYPES.ROOM_MEMBER)
    .map((e) => ({ userId: e.state_key, displayname: e.content?.displayname }));
  let vtt = null;
  if (vttState && Object.keys(vttState).length > 0) {
    vtt = {
      campaignName: vttState.name || '',
      system: vttState.system || null,
      gmNames: (Array.isArray(vttState.gm_user_ids) ? vttState.gm_user_ids : [])
        .map((id) => memberDisplayName({ state: { roomMembers } }, id)),
    };
  }

  return {
    roomId,
    name: name || roomId,
    memberCount,
    accessible,
    encrypted: isRoomEncrypted(stateArr),
    vtt,
    characters,
    npcs,
    joinRule,
  };
}

function visibilityLabel(joinRule) {
  if (joinRule === 'public') return 'Public';
  if (joinRule === 'knock' || joinRule === 'knock_restricted') return 'GM approves requests';
  if (joinRule === 'invite') return 'Invite only';
  return '';
}

function previewDisplayName(preview, explicitName = '') {
  if (explicitName && !isRoomId(explicitName)) return explicitName;
  if (preview.vtt?.campaignName) return preview.vtt.campaignName;
  if (preview.name && !isRoomId(preview.name)) return preview.name;
  return preview.accessible ? 'Unnamed room' : 'Private room';
}

function campaignLabel(preview) {
  if (preview.vtt?.campaignName) return preview.vtt.campaignName;
  return preview.name && !isRoomId(preview.name) ? preview.name : '';
}

function shouldSkipPreview(preview, idOrAlias) {
  return (
    isRoomId(idOrAlias)
    && !preview.accessible
    && !preview.notFound
    && !preview.encrypted
    && !preview.vtt
    && !preview.joinRule
    && preview.memberCount === 0
  );
}

function buildPreviewBody(preview) {
  const { memberCount, vtt, characters, npcs, joinRule, accessible, notFound, encrypted } = preview;
  const safeName = escapeHtml(previewDisplayName(preview));
  const metaParts = [
    memberCount ? `${memberCount} member${memberCount === 1 ? '' : 's'}` : '',
    visibilityLabel(joinRule),
  ].filter(Boolean);
  const memberLine = metaParts.length
    ? `<div class="room-meta">${escapeHtml(metaParts.join(' · '))}</div>`
    : '';

  let warning = '';
  if (notFound) {
    warning = '<p class="error visible" style="margin: var(--space-xl) 0;">' + CAMPAIGN_NOT_FOUND + '</p>';
  } else if (encrypted) {
    warning = `<p class="error visible" style="margin: var(--space-xl) 0;">${escapeHtml(ENCRYPTED_ROOM_MESSAGE)}</p>`;
  } else if (!accessible) {
    warning = '<p style="margin: var(--space-xl) 0; opacity: 0.85;">Private room - details are hidden until you join.</p>';
  }

  let campaign = '';
  if (vtt) {
    const gms = vtt.gmNames.length
      ? `<div>GM: ${vtt.gmNames.map(escapeHtml).join(', ')}</div>`
      : '';
    const systemLabel = rulesetDisplayName(vtt.system);
    const name = campaignLabel(preview);
    const nameLine = name ? `<div><strong>Campaign:</strong> ${escapeHtml(name)}</div>` : '';
    campaign = `
      <div style="margin: var(--space-xl) 0; padding: var(--space-lg); background: var(--color-background-secondary); border-radius: 6px;">
        ${nameLine}
        <div><strong>System:</strong> ${escapeHtml(systemLabel)}</div>
        ${gms}
      </div>`;
  } else if (accessible && !encrypted) {
    campaign = '<p style="margin: var(--space-xl) 0; opacity: 0.85;">No campaign here yet. The room opens as plain chat, and a GM can set one up later.</p>';
  }

  const publicNotice = isPublicJoinRule(joinRule) && !encrypted
    ? `<p style="margin: var(--space-xl) 0;">${escapeHtml(PUBLIC_ROOM_NOTICE)}</p>`
    : '';

  let roster = '';
  const lines = [];
  if (characters.length) {
    lines.push(`<div><strong>Characters (${characters.length}):</strong> ${characters.map((c) => escapeHtml(c.name)).join(', ')}</div>`);
  }
  if (npcs.length) {
    lines.push(`<div><strong>NPCs (${npcs.length}):</strong> ${npcs.map((n) => escapeHtml(n.name)).join(', ')}</div>`);
  }
  if (lines.length) {
    roster = `<div style="margin: var(--space-xl) 0;">${lines.join('')}</div>`;
  }

  const isKnock = joinRule === 'knock' || joinRule === 'knock_restricted';
  const confirmLabel = notFound || encrypted
    ? null
    : (isKnock ? 'Request to join' : 'Join');
  const confirmBtn = confirmLabel
    ? `<button type="button" class="dbt btn-primary" data-confirm>${escapeHtml(confirmLabel)}</button>`
    : '';

  return `
    <div class="room-name" style="font-size: 1.2em; margin-bottom: var(--space-xs);">${safeName}</div>
    ${memberLine}
    ${warning}
    ${publicNotice}
    ${campaign}
    ${roster}
    <div class="form-actions" style="margin-top: var(--space-2xl);">
      <button type="button" class="dbt" data-cancel>Cancel</button>
      ${confirmBtn}
    </div>
  `;
}

function RoomPreviewBody({ preview, onConfirm, onCancel, onClose }) {
  const rootRef = useRef(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const cancel = root.querySelector('[data-cancel]');
    const conf = root.querySelector('[data-confirm]');
    const onCancelClick = () => { onClose(); onCancel?.(); };
    const onConfirmClick = () => { onClose(); onConfirm?.(); };
    cancel?.addEventListener('click', onCancelClick);
    conf?.addEventListener('click', onConfirmClick);
    return () => {
      cancel?.removeEventListener('click', onCancelClick);
      conf?.removeEventListener('click', onConfirmClick);
    };
  }, []);
  // eslint-disable-next-line vtt/no-raw-html-interpolation -- buildPreviewBody escapes every room-supplied field with escapeHtml
  return h('div', { ref: rootRef, dangerouslySetInnerHTML: { __html: buildPreviewBody(preview) } });
}

export function showRoomPreview(preview, handlers = {}) {
  const { onConfirm, onCancel } = handlers;
  return openModal((close) =>
    h(Modal, {
      id: 'room-preview-modal', title: 'Confirm join', maxWidth: '480px',
      autoFocusSelector: '[data-confirm], [data-cancel]', onClose: close,
    }, h(RoomPreviewBody, { preview, onConfirm, onCancel, onClose: close })),
  );
}

export async function confirmAndEnterRoom(app, idOrAlias, displayName, forceWizard = false, via = []) {
  app.appLog.add('info', `→ confirmAndEnterRoom ${idOrAlias}`);
  let preview;
  try {
    preview = await previewRoom(app.auth.client, idOrAlias, via);
    app.appLog.add('info', `  preview ok name="${preview?.name ?? ''}" notFound=${!!preview?.notFound}`);
  } catch (err) {
    app.appLog.add('error', `✗ preview failed: ${err.message}`);
    app.setError('discovery-error', `Could not look up this campaign: ${describeNetworkError(err)}`);
    return;
  }
  const roomTitle = previewDisplayName(preview, displayName);
  if (shouldSkipPreview(preview, idOrAlias)) {
    app.appLog.add('info', '  skipping empty raw-ID preview -> enterRoom');
    return enterRoom(app, idOrAlias, roomTitle, forceWizard, via);
  }
  app.appLog.add('info', '  showing room-preview modal');
  showRoomPreview(preview, {
    onConfirm: () => {
      app.appLog.add('info', '  modal confirmed -> enterRoom');
      return enterRoom(app, idOrAlias, roomTitle, forceWizard, via);
    },
    onCancel: () => app.appLog.add('info', '  modal cancelled'),
  });
}

/** Resume skips the Confirm join modal for a room the user is already in. */
export async function resumeRoom(app, roomId, roomName) {
  const joined = await app.auth.client.getJoinedRooms().catch(() => []);
  if (joined.includes(roomId)) return enterRoom(app, roomId, roomName);
  return confirmAndEnterRoom(app, roomId, roomName);
}
