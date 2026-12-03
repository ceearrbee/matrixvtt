/**
 * First-time-setup Preact component. Blank-campaign
 * choice + optional imports + confirm button. The save orchestration
 * is in `./setup/save-flow.js`; this component only collects the
 * user's choice and passes it in.
 */

import { h, Fragment } from 'preact';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { useRef, useState } from 'preact/hooks';
import { MODAL_WIDTHS } from '../utils/ui-constants.js';
import { chosen } from './confirm-dialogs.jsx';
import { _countResidualEntities } from './setup-tombstone.js';
import { runSetupFlow } from './setup/save-flow.js';
import { checkBeforeReplace, UNREADABLE_ROOM_MESSAGE } from './setup/replace-guard.js';
import { HelpIcon } from './HelpIcon.jsx';
import { docsHref } from '../utils/docs-link.js';
import { READABLE_ROOM_NOTICE } from '../utils/room-access.js';
import { VTT_EVENTS } from '../utils/constants.js';
import { DEFAULT_RULESET_SLUG } from '../state/rulesets.js';
import { RulesetCards } from './RulesetCards.jsx';
import { StarterSceneCheckbox } from './StarterSceneCheckbox.jsx';

const MODAL_ID = 'setup-wizard';

function HelpLink({ slug, label }) {
  const href = docsHref(`formats/${slug}`);
  return h('a', {
    class: 'help-link', href, target: '_blank', rel: 'noopener',
    'aria-label': label, title: label,
  }, '?');
}

function ResidualBanner({ residualCount, onResume }) {
  if (!residualCount) return null;
  return h(Fragment, null, [
    h('div', { class: 'wizard-banner' }, [
      h('strong', null, 'This room already holds a campaign.'),
      ' Resume it to keep the existing campaign, or create a new campaign to replace it.',
    ]),
    h('button', {
      type: 'button', class: 'dbt wizard-resume-btn',
      onClick: onResume,
    }, 'Resume this campaign'),
  ]);
}

// Room creation already collected the name and the system on the
// standalone create form. Read them back instead of asking twice.
function CampaignSummary({ presets, pending }) {
  const systemName = presets[pending.system]?.meta?.name ?? pending.system;
  return h('p', { class: 'wizard-summary editorial-body' }, [
    h('strong', null, pending.name),
    ` · ${systemName}`,
  ]);
}

function CampaignFields({ presets, refs, system, onSystemChange }) {
  return h(Fragment, null, [
    h('div', { class: 'form-group' }, [
      h('label', { class: 'form-label', for: 'campaign-name' }, 'Campaign name'),
      h('input', {
        type: 'text', class: 'form-input', id: 'campaign-name',
        placeholder: 'My epic campaign',
        ref: refs.name,
      }),
    ]),
    h('div', { class: 'form-group' }, [
      h(RulesetCards, {
        id: 'campaign-system', presets, value: system, onChange: onSystemChange,
        legendExtra: h(HelpIcon, { term: 'ruleset' }),
      }),
    ]),
  ]);
}

function ImportDisclosure({ refs }) {
  return h('details', { class: 'wizard-imports' }, [
    h('summary', null, 'Import existing content'),
    h('div', { class: 'wizard-box wizard-box--imports' }, [
      ImportRow({ label: 'Full campaign archive', hint: 'a campaign backup, overrides all other options', slug: 'campaign', refKey: refs.campaignFile, accept: '.json,application/json' }),
      ImportRow({ label: 'Custom ruleset', hint: 'a ruleset file, overrides the game system', slug: 'ruleset', refKey: refs.rulesetFile, accept: '.json,.vttruleset.json' }),
      ImportRow({ label: 'Characters', hint: 'text exported from MatrixVTT', slug: 'characters', refKey: refs.charsFile, accept: '.md,.markdown,.txt' }),
      ImportRow({ label: 'NPCs', hint: 'text exported from MatrixVTT', slug: 'npcs', refKey: refs.npcsFile, accept: '.md,.markdown,.txt' }),
    ]),
  ]);
}

function BlankOptions({ presets, refs, pending, system, onSystemChange, starterScene, onStarterChange }) {
  return h('div', { class: 'wizard-options' }, [
    pending
      ? h(CampaignSummary, { presets, pending })
      : h(CampaignFields, { presets, refs, system, onSystemChange }),
    h(StarterSceneCheckbox, { id: 'wizard-starter', checked: starterScene, onChange: onStarterChange }),
    h(ImportDisclosure, { refs }),
  ]);
}

function ImportRow({ label, hint, slug, refKey, accept }) {
  return h('label', { class: 'wizard-import-row' }, [
    h('span', null, [
      label,
      ' ',
      h('small', null, `(${hint})`),
      ' ',
      h(HelpLink, { slug, label: `${label} format help` }),
    ]),
    h('input', { type: 'file', accept, ref: refKey }),
  ]);
}

function SetupWizardBody({ ui, close }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const askingRef = useRef(false);
  const pending = ui._pendingCampaign ?? null;
  const [system, setSystem] = useState(pending?.system ?? DEFAULT_RULESET_SLUG);
  const [starterScene, setStarterScene] = useState(pending?.starterScene === true);
  const residualCount = _countResidualEntities(ui);
  const presets = ui.state.constructor.getGameSystemPresets();

  const refs = {
    name: useRef(null),
    campaignFile: useRef(null), rulesetFile: useRef(null),
    charsFile: useRef(null), npcsFile: useRef(null),
  };

  const isNewPendingRoom = Boolean(
    (pending || ui.state?.settings?.pending_setup) && residualCount === 0,
  );

  // Non-destructive exit: close the wizard and proceed with whatever
  // state the room has. Doubles as "Resume existing session" (residual
  // banner) and the always-available "Just open the room" escape hatch.
  const onResume = () => {
    // forceWizard cleared here so subsequent render() won't reopen the wizard.
    ui._forceWizard = false;
    close();
  };

  // Closing a brand-new unconfigured room asks what to do with it. A
  // dismissal of the question leaves the wizard open, and Escape also
  // reaches this wizard while the question is open, hence the guard.
  const onCancel = async () => {
    const asksAboutRoom = isNewPendingRoom && ui.widgetManager?.isAppClient;
    let leave = false;
    if (asksAboutRoom) {
      if (askingRef.current) return;
      askingRef.current = true;
      let choice;
      try {
        choice = await chosen(
          `Setup is not finished, so "${pending?.name || 'this campaign'}" is not a campaign yet. ` +
          'Keep it as a chat room, or leave the room?',
          {
            id: 'close-new-campaign-choice', title: 'Close setup',
            choices: [
              { value: 'keep', label: 'Keep as chat room' },
              { value: 'leave', label: 'Leave room', className: 'dbt--danger' },
            ],
          },
        );
      } finally {
        askingRef.current = false;
      }
      if (!choice) return;
      leave = choice === 'leave';
    }
    ui._forceWizard = false;
    ui._pendingCampaign = null;
    close();
    if (leave) {
      window.dispatchEvent(new CustomEvent(VTT_EVENTS.LEAVE_ROOM, { detail: { skipConfirm: true } }));
    }
  };

  const onConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setProblem('');

    const check = await checkBeforeReplace(ui, residualCount);
    if (check !== 'go') {
      if (check === 'unreadable') setProblem(UNREADABLE_ROOM_MESSAGE);
      setBusy(false);
      return;
    }

    /** @type {import('./setup/save-flow.js').WizardChoice} */
    const choice = {
      kind: 'blank',
      campaignName: pending?.name || refs.name.current?.value || 'New campaign',
      gameSystem: system,
      starterScene,
      imports: {
        campaign: refs.campaignFile.current?.files?.[0],
        ruleset: refs.rulesetFile.current?.files?.[0],
        characters: refs.charsFile.current?.files?.[0],
        npcs: refs.npcsFile.current?.files?.[0],
      },
    };
    try {
      await runSetupFlow(ui, choice, close);
    } catch (err) {
      setBusy(false);
      throw err;
    }
  };

  return h(Modal, {
    id: MODAL_ID,
    title: 'Create your campaign',
    eyebrow: 'MatrixVTT',
    maxWidth: MODAL_WIDTHS.LARGE,
    guardUnsaved: true,
    // Dismissing an existing room opens it as-is; a brand-new pending room cleans up.
    onClose: onCancel,
  }, [
    h(ResidualBanner, { residualCount, onResume }),
    h('p', { class: 'editorial-body wizard-intro' }, [
      'You start with an empty table and add maps, characters and pages from there. ',
      h('a', {
        class: 'help-link help-link--inline',
        href: docsHref('guide/gm-quickstart'),
        target: '_blank', rel: 'noopener',
      }, 'Read the GM quickstart'),
    ]),
    h('p', { class: 'form-hint wizard-readable' }, READABLE_ROOM_NOTICE),
    h(BlankOptions, {
      presets, refs, pending, system, onSystemChange: setSystem,
      starterScene, onStarterChange: setStarterScene,
    }),
    problem && h('p', { class: 'form-error', role: 'alert' }, problem),
    h('div', { class: 'form-actions wizard-actions' }, [
      h('button', {
        type: 'button', class: 'standalone-link-btn',
        'data-wizard-open-room': '',
        onClick: onResume,
        disabled: busy,
      }, 'Keep as chat room'),
      h('button', {
        type: 'button', class: 'dbt btn-primary',
        onClick: onConfirm,
        disabled: busy,
      }, 'Create campaign'),
    ]),
  ]);
}

// Module-level disposer so `closeSetupWizard()` can tear down a mounted
// wizard before a new one opens.
let _disposeWizard = null;

export function renderSetupWizard(ui) {
  // Defensive: if a previous wizard mount somehow survived, unmount it
  // before opening a new one.
  closeSetupWizard();

  _disposeWizard = openModal((dispose) => {
    const close = () => {
      dispose();
      _disposeWizard = null;
    };
    return h(SetupWizardBody, { ui, close });
  });
}

export function closeSetupWizard() {
  const dispose = _disposeWizard;
  _disposeWizard = null;
  dispose?.();
}
