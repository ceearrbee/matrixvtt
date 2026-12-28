import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { confirmKick, confirmBan, confirmMakeGm } from './destructive-actions.js';
import { MicIcon, KickIcon, BanIcon, StarIcon } from './icons/index.jsx';
import { canSendStateEventType, getAllGmUserIds } from '../state/reader.js';
import { EVENT_TYPES } from '../utils/constants.js';

/** @param {{ ui: any, isGM: boolean, onAction?: () => void }} props `onAction` runs when a button of a member is pressed. */
export function PresenceBadge({ ui, isGM, onAction }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const members = ui.state.roomMembers || [];
  if (members.length === 0) return null;

  const myUserId = ui.widgetManager?.userId;
  const gmIds = new Set(getAllGmUserIds(ui.state));
  const inCall = members.filter(m => m.inCall).length;

  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
    triggerRef.current.focus();
  };

  return h('div', { class: 'presence-badge', ref: rootRef, onKeyDown }, [
    h('button', {
      type: 'button',
      ref: triggerRef,
      class: 'presence-badge__trigger',
      style: 'background:none;border:none;padding:0;font:inherit;color:inherit;',
      'aria-label': `${members.length} online`,
      'aria-expanded': String(open),
      onClick: () => setOpen(o => !o),
    }, [
      h('span', { class: 'presence-dot', 'aria-hidden': 'true' }),
      `${members.length} online`,
      inCall > 0 && h('span', { class: 'presence-badge__call' }, [
        ' · ', h(MicIcon, {}), ` ${inCall}`,
      ]),
    ]),
    h('div', { class: `presence-popover${open ? ' open' : ''}`, role: 'list', 'aria-label': 'People in this room' },
      members.map(m => h(MemberRow, { m, isMe: m.userId === myUserId, isGM, gmIds, ui, onAction, key: m.userId }))),
  ]);
}

function MemberRow({ m, isMe, isGM, gmIds, ui, onAction }) {
  const showActions = isGM && !isMe;
  const stop = (fn) => (e) => { e.stopPropagation(); onAction?.(); fn(); };
  const memberName = m.displayname || m.userId;
  return h('div', { class: 'presence-member', role: 'listitem' }, [
    h('span', { class: 'presence-member__name' }, [
      gmIds.has(m.userId) ? h(StarIcon, {}) : '',
      m.inCall && h(MicIcon, {}),
      m.inCall ? ' ' : '',
      memberName,
    ]),
    showActions && h('div', { class: 'presence-member__actions' }, [
      !gmIds.has(m.userId) && canSendStateEventType(ui.state, EVENT_TYPES.POWER_LEVELS) && h('button', {
        class: 'dbt dbt--compact',
        title: `Give ${memberName} the GM tools`,
        'aria-label': `Make ${memberName} a GM`,
        onClick: stop(() => confirmMakeGm(ui, m.userId, m.displayname)),
      }, [h(StarIcon, {}), ' Make GM']),
      h('button', {
        class: 'dbt dbt--compact',
        title: `Kick ${memberName} from room`,
        'aria-label': `Kick ${memberName}`,
        onClick: stop(() => confirmKick(ui, m.userId, m.displayname)),
      }, [h(KickIcon, {}), ' Kick']),
      h('button', {
        class: 'dbt dbt--compact',
        title: `Ban ${memberName} from room`,
        'aria-label': `Ban ${memberName}`,
        style: 'color:var(--color-text-danger)',
        onClick: stop(() => confirmBan(ui, m.userId, m.displayname)),
      }, [h(BanIcon, {}), ' Ban']),
    ]),
  ]);
}
