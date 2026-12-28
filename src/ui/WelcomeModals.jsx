/**
 * The waiting-for-GM / auth-failure screen a player
 * sees when a room has no session yet.
 */

import { h } from 'preact';
import { useState } from 'preact/hooks';
import { VTT_EVENTS } from '../utils/constants.js';
import { probeRoomSnapshotState } from '../utils/room-snapshot-probe.js';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';

const RECHECK_MESSAGES = {
  absent: 'No campaign yet. Ask the GM to set one up, then try again.',
  unknown: 'Could not check just now. Try again.',
};

function WaitingForGMModal({ ui, authOk, diag = null, onClose }) {
  const [recheck, setRecheck] = useState('');
  const [checking, setChecking] = useState(false);
  const [title, body] = !authOk
    ? [
        "Couldn't sign you in",
        `MatrixVTT couldn't confirm your sign-in.<br>
         Reload the page. If that doesn't help, ask the GM.`
      ]
    : [
        'Waiting for GM',
        `No campaign has been set up in this room yet.<br>
         You can join as soon as the GM sets one up.`
      ];

  const onBack = () => {
    onClose();
    window.dispatchEvent(new CustomEvent(VTT_EVENTS.RETURN_TO_ROOMS));
  };

  const onRetry = async () => {
    setChecking(true);
    const state = await probeRoomSnapshotState(ui.widgetManager?.getApi?.());
    if (state === 'present') {
      window.location.reload();
      return;
    }
    setRecheck(RECHECK_MESSAGES[state]);
    setChecking(false);
  };

  return h(Modal, {
    id: 'waiting-gm-modal',
    title,
    maxWidth: '420px',
    onClose,
  }, [
    h('p', {
      class: 'welcome-modal__body',
      // eslint-disable-next-line vtt/no-raw-html-interpolation -- body is one of two literal strings above
      dangerouslySetInnerHTML: { __html: body },
    }),
    diag && h('details', { class: 'welcome-modal__diag' }, [
      h('summary', null, 'Details for the GM'),
      h('p', { 'data-waiting-diag': '' },
        `Signed in as ${diag.userId}. ${diag.readFailed
          ? 'Could not verify your room permissions due to a connection or server error. Try again.'
          : diag.level >= 50
            ? 'Your account has GM permission in this room.'
            : 'Your account has player permission here (only a GM can set up a campaign).'}`),
    ]),
    h('p', { class: 'welcome-modal__body', role: 'status', 'data-waiting-status': '' }, recheck),
    h('div', { class: 'form-actions welcome-modal__actions' }, [
      !authOk && h('button', { type: 'button', class: 'dbt btn-primary w-full', onClick: () => window.location.reload() }, 'Reload'),
      authOk && h('button', { type: 'button', class: 'dbt btn-primary w-full', disabled: checking, onClick: onRetry }, checking ? 'Checking…' : 'Retry'),
      ui.widgetManager?.isAppClient && h('button', { type: 'button', class: 'dbt w-full', onClick: onBack }, 'Back to campaigns'),
    ]),
  ]);
}

export function showWaitingForGM(ui, authOk, diag = null) {
  openModal((close) => h(WaitingForGMModal, { ui, authOk, diag, onClose: close }));
}
