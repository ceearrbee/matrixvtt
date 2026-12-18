
import { importCampaign } from '../../state/campaign-sync.js';
import { runWithProgress, waitForQueueDrain } from '../progress-modal.js';
import { bumpLogVersion } from '../../state/ui-signals.js';
import {
  tombstoneStaleEvents, _fetchStaleVttEvents,
} from '../setup-tombstone.js';
import {
  saveInitialState, verifyInitialSave, countInitialSaveSteps,
} from '../setup-persistence.js';
import { publishListedSettings } from '../../state/campaign-listing.js';
import { showNextStepsAgain } from '../next-steps-session.js';
import { showInvitePlayerModal } from '../InvitePlayerModal.jsx';
import { setupInviteOpenSignal } from '../arrival-queue.js';
import { tableLookOn } from '../look.js';
import { describeError, VTTError, ErrorType } from '../../utils/errorHandling.js';
import { validateRuleset } from '../../engine/validateRuleset.js';
import { formatEntityTypeLabel } from '../../utils/format.js';

/**
 * @typedef {Object} WizardChoice
 * @property {'blank'} kind
 * @property {string} [campaignName]
 * @property {string} [gameSystem]
 * @property {boolean} [starterScene]
 * @property {{campaign?: File, ruleset?: File, characters?: File, npcs?: File}} [imports]
 */

export async function runSetupFlow(ui, /** @type {WizardChoice} */ choice, onDone) {
  ui.state.setCleaningUp(true);
  try {
    const stale = await _fetchStaleVttEvents(ui);

    ui.state.initBlankCampaign(choice.campaignName || 'New campaign', choice.gameSystem, {
      starterScene: choice.starterScene === true,
      mapDown: !tableLookOn(),
    });
    await _applyImports(ui, choice.imports ?? {});

    await runWithProgress([
      { title: 'Clearing previous campaign', total: stale.length,
        run: (onProgress) => tombstoneStaleEvents(ui, stale, onProgress) },
      { title: 'Saving campaign', total: countInitialSaveSteps(ui),
        run: (onProgress) => saveInitialState(ui, onProgress) },
      { title: 'Finalizing writes', total: 0,
        run: (onProgress, setTotal) => waitForQueueDrain(ui.state, onProgress, setTotal) },
      { title: 'Verifying', total: 1,
        run: async (onProgress) => {
          const result = await verifyInitialSave(ui, stale);
          onProgress(1, result.verified
            ? 'all writes confirmed'
            : `${result.discrepancies.length} discrepanc${result.discrepancies.length === 1 ? 'y' : 'ies'}`);
          if (!result.verified) {
            const sample = result.discrepancies.slice(0, 3)
              .map((d) => `${formatEntityTypeLabel(d.type)}: ${d.issue}`).join('; ');
            throw new VTTError(
              ErrorType.STATE_WRITE,
              `${result.discrepancies.length} write(s) didn't land on the server (e.g. ${sample}). Reload and try again, or export a backup first.`,
            );
          }
        } },
      // Publish a Yjs snapshot now that the seed writes are in. Without
      // this, loadInitialState on the next reload finds nothing in /state
      // (Yjs data lives in com.matrixvtt.yjs.update *timeline* events, which
      // arrive asynchronously via /sync) - so renderUI hits noMap and the
      // wizard fires every reload. publishYjsSnapshot returns false if any
      // chunk fails (rate limit, network). If it fails we MUST NOT finalize
      // - throw so the wizard stays open and the user can retry, rather than
      // closing onto a fragile room that re-fires the wizard on reload.
      { title: 'Saving snapshot', total: 1,
        run: async (onProgress) => {
          const { publishYjsSnapshot } = await import('../../state/yjs-snapshot-publish.js');
          const published = await publishYjsSnapshot(ui.state);
          onProgress(1, published ? 'snapshot saved' : 'failed');
          if (!published) {
            throw new VTTError(
              ErrorType.STATE_WRITE,
              "The campaign didn't finish saving. The server may be asking us to slow down, " +
              'or this account may not be allowed to save in this room. Wait a few seconds, then press Create campaign again.',
            );
          }
        } },
    ]);
  } finally {
    ui.state.setCleaningUp(false);
  }

  // Only reached when every phase above (including the snapshot publish)
  // succeeded - so finalizing here can't strand a half-saved room.
  await _listCampaign(ui);
  ui.activityLog = [];
  ui._seenLogEventIds = new Set();
  onDone();
  ui.updateMapPanel();
  bumpLogVersion();

  // The shell's NextSteps checklist is the confirmation the GM sees
  // here: it names what is left to do and carries the invite link,
  // where the old toast said "you are the GM" and then vanished. Clear
  // any earlier dismissal so a fresh campaign gets the list back.
  showNextStepsAgain(ui.widgetManager?.userId);
  // Table begins in the book and asks for players on the next paper.
  if (tableLookOn()) return;
  setupInviteOpenSignal.value = true;
  showInvitePlayerModal(ui);
}

// Without this the room keeps the pending_setup flag and discovery hides it.
async function _listCampaign(ui) {
  try {
    await publishListedSettings(ui.state);
  } catch (err) {
    ui._toast(describeError("The campaign was saved but may not appear in your campaign list", err), 'error');
  }
}

async function _applyImports(ui, files) {
  // Full campaign archive wins: it replaces entities produced by
  // initBlankCampaign, so per-type imports on top would be misleading.
  if (files.campaign) {
    try {
      const data = JSON.parse(await files.campaign.text());
      importCampaign(ui.state, data);
      ui._toast(`Imported campaign "${data.settings?.name ?? 'unnamed'}"`, 'success');
    } catch (err) {
      ui._toast(describeError('Campaign import failed', err), 'error');
    }
    return;
  }

  if (files.ruleset) {
    try {
      const data = JSON.parse(await files.ruleset.text());
      if (data.vtt_export_type !== 'ruleset') {
        throw new Error('not a valid ruleset file');
      }
      const { vtt_export_type: _exportType, vtt_version: _version, system: importedSystem, ...systemConfig } = data;
      const check = validateRuleset(systemConfig);
      if (!check.valid) {
        throw new VTTError(ErrorType.VALIDATION, `The ruleset has a problem: ${check.errors[0]}.`);
      }
      ui.state.settings = {
        ...ui.state.settings,
        system: importedSystem || 'custom',
        systemConfig,
      };
    } catch (err) {
      ui._toast(describeError('Ruleset import failed', err), 'error');
    }
  }

  if (files.characters) {
    try { await ui.importMarkdown(await files.characters.text()); }
    catch (err) { ui._toast(describeError('Characters import failed', err), 'error'); }
  }
  if (files.npcs) {
    try { await ui.importMarkdown(await files.npcs.text()); }
    catch (err) { ui._toast(describeError('NPCs import failed', err), 'error'); }
  }
}
