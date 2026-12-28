/**
 * Standalone discovery screen.
 *
 * Renders into the main pane of `StandaloneShell`. The shell's sidebar
 * owns the brand, Docs link, Sign Out, and Factory Reset - this screen
 * is just the section list.
 */

import { h } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';
import { confirmAndEnterRoom } from './discovery/room-preview.js';
import { reportOpenError } from './discovery/open-error.js';
import { useOpening } from './DiscoveryCards.jsx';
import { clearRecentSessionsForUser, loadRecentSessions } from './sessionStore.js';
import { confirmed } from '../ui/confirm-dialogs.jsx';
import { parseRoomTarget } from './room-target.js';
import { getGameSystemPresets, DEFAULT_RULESET_SLUG } from '../state/rulesets.js';
import { consumePendingInvite, loadPendingInvite } from './pending-invite.js';
import { RulesetCards } from '../ui/RulesetCards.jsx';
import { Field } from '../ui/form-kit/Field.jsx';
import { StarterSceneCheckbox } from '../ui/StarterSceneCheckbox.jsx';
import { hasRoomsSignal } from './discovery/has-rooms.js';

const PRESETS = getGameSystemPresets();
const JOIN_HELP = 'Paste the invite link your GM sent, or an address like #game:matrix.org.';

export function DiscoveryScreen({ app }) {
  const hasRooms = hasRoomsSignal.value;
  // Open for a new account, which has nothing else to do here. Only the user
  // closes it after that, so a scan landing mid-typing cannot hide the form.
  const [createOpen, setCreateOpen] = useState(
    () => !hasRooms && !loadRecentSessions().some((s) => s.userId === app.auth?.userId),
  );
  const hadRooms = useRef(hasRooms);
  useEffect(() => {
    if (hadRooms.current && !hasRooms) setCreateOpen(true);
    hadRooms.current = hasRooms;
  }, [hasRooms]);
  const [newRoomInput, setNewRoomInput] = useState('');
  const [createRoomInput, setCreateRoomInput] = useState('');
  const [system, setSystem] = useState(DEFAULT_RULESET_SLUG);
  const [knockable, setKnockable] = useState(true);
  const [starterScene, setStarterScene] = useState(false);

  const openNewSession = async () => {
    if (!newRoomInput.trim()) return;
    const parsed = parseRoomTarget(newRoomInput);
    // Explicit === false: tsc only narrows the union through the
    // discriminant with an equality check while strictNullChecks is off.
    if (parsed.ok === false) {
      app.setError('join-error', parsed.error);
      return;
    }
    app.setError('join-error', '');
    app.setError('discovery-error', '');
    app.setError('discovery-notice', '');
    await confirmAndEnterRoom(app, parsed.target, parsed.target, false, parsed.via);
  };

  const [invite] = useState(loadPendingInvite);
  const { opening: continuing, run: onContinue } = useOpening(() => consumePendingInvite(app), (err) => reportOpenError(app, err));
  const { opening, run: onNewSession } = useOpening(openNewSession, (err) => reportOpenError(app, err));

  const onCreateRoom = () => {
    app.handleCreateRoom?.();
  };

  const onClearRecent = async () => {
    if (!app.auth?.userId) return;
    const ok = await confirmed('Remove every campaign from your recent list in this browser? The campaigns themselves stay as they are.', {
      title: 'Clear recent campaigns', confirmText: 'Clear list', confirmClass: 'dbt--danger',
    });
    if (!ok) return;
    clearRecentSessionsForUser(app.auth.userId);
    await app.loadDiscovery();
  };

  return h('div', { class: 'discovery-card' }, [
    h('div', { class: 'discovery-account' }, [
      h('div', { id: 'discovery-name', class: 'discovery-name' }),
      h('div', { id: 'discovery-userid', class: 'discovery-userid' }),
    ]),

    h('div', { id: 'discovery-error', class: 'auth-error', role: 'alert' }),
    h('div', { id: 'discovery-notice', class: 'auth-notice', role: 'status' }),

    invite && h('div', { id: 'continue-invite', class: 'auth-notice visible' }, [
      h('span', null, 'You opened an invite link and have not joined yet. '),
      h('button', { type: 'button', class: 'dbt dbt--sm', disabled: continuing, onClick: onContinue }, 'Continue to the campaign'),
    ]),

    h('div', { class: 'section-heading', id: 'invites-heading', style: 'display:none' }, 'Pending invites'),
    h('div', { id: 'invites-list' }),

    h('div', {
      class: 'section-heading', id: 'recent-heading',
      style: 'display: flex; align-items: center; justify-content: space-between;',
    }, [
      h('span', null, 'Recent campaigns'),
      h('button', {
        class: 'standalone-link-btn', id: 'clear-recent-btn',
        title: 'Clear all recent campaigns from this browser',
        onClick: onClearRecent
      }, 'Clear all')
    ]),
    h('div', { id: 'recent-list' }),
    h('p', { id: 'recent-empty', class: 'room-empty', style: 'display:none' },
      'No recent campaigns yet. Open an invite link, or create one below.'),

    h('div', { class: 'section-heading' }, 'Active campaigns'),
    h('div', { id: 'active-loading', class: 'discovery-loading', style: 'display:flex;align-items:center;gap:var(--space-md);' }, [
      h('span', null, 'Loading campaigns…'),
      h('button', {
        class: 'standalone-link-btn', id: 'cancel-scan-btn',
        'aria-label': 'Cancel campaign scan',
        // The chunked scan loop checks this flag between chunks and
        // renders whatever it fetched so far.
        onClick: () => { app.scanCancelled = true; },
      }, 'Cancel')
    ]),
    h('div', { id: 'active-list' }),
    h('p', { id: 'active-empty', class: 'room-empty', style: 'display:none' },
      'No campaigns found. Start a new campaign below, or use Show other rooms to start one in a room you already have.'),

    h('button', {
      id: 'other-rooms-toggle',
      type: 'button',
      class: 'standalone-link-btn',
      style: 'display:none; margin-top:var(--space-md);',
      title: 'Show the other rooms you are in. Open one to start a campaign there.',
    }),
    h('div', { id: 'other-list', style: 'display:none; margin-top:var(--space-md);' }),

    h('div', { class: 'section-heading' }, 'Join a campaign'),
    h(Field, { id: 'new-session-input', label: 'Room link or address', help: JOIN_HELP }, (attrs) =>
      h('div', { class: 'new-session-form' }, [
        h('input', {
          ...attrs, type: 'text',
          placeholder: 'Paste an invite link or room address',
          autocomplete: 'off', value: newRoomInput,
          onInput: (e) => setNewRoomInput(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') onNewSession(); }
        }),
        h('button', {
          class: 'dbt btn-primary', id: 'new-session-btn', disabled: opening, onClick: onNewSession,
        }, opening ? 'Opening…' : 'Join')
      ])),
    h('div', { id: 'join-error', class: 'auth-error', role: 'alert' }),

    h('details', {
      class: 'discovery-create', open: createOpen,
      onToggle: (e) => setCreateOpen(/** @type {HTMLDetailsElement} */ (e.currentTarget).open),
    }, [
      h('summary', { class: 'section-heading' }, 'Start a new campaign'),
      h('p', { class: 'room-empty', style: 'margin-top: 0;' },
        'Creating a campaign makes you its GM. Players join through the invite link you share.'),
      h('div', { class: 'create-room-form' }, [
        h('label', { for: 'create-room-input', class: 'sr-only' }, 'Campaign name'),
        h('input', {
          id: 'create-room-input', class: 'form-input', type: 'text',
          placeholder: 'My epic campaign', autocomplete: 'off',
          value: createRoomInput,
          onInput: (e) => setCreateRoomInput(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') onCreateRoom(); }
        }),
      ]),
      h('div', { class: 'create-room-system-row' }, [
        h(RulesetCards, { id: 'create-room-system', presets: PRESETS, value: system, onChange: setSystem }),
      ]),
      h('div', { class: 'create-room-knock-row' }, [
        h('label', { class: 'form-check-row' }, [
          h('input', {
            type: 'checkbox', id: 'create-room-knock', checked: knockable,
            'aria-describedby': 'create-room-knock-help',
            onChange: (e) => setKnockable(e.target.checked),
          }),
          h('span', null, 'Players can ask to join with the invite link'),
        ]),
        h('p', { id: 'create-room-knock-help', class: 'form-hint' },
          'You see each request and choose who gets in. Turn this off and only players you invite by Matrix ID can join.'),
      ]),
      h(StarterSceneCheckbox, { id: 'create-room-starter', checked: starterScene, onChange: setStarterScene }),
      h('button', { class: 'dbt btn-primary', id: 'create-room-btn', onClick: onCreateRoom }, 'Create campaign'),
      h('div', { id: 'create-error', class: 'auth-error', role: 'alert' }),
    ]),

    h('div', { id: 'inspector-host' }),
  ]);
}
