/**
 * Attaches import / export methods to the UI controller.
 *
 * Every method here is a thin adapter. Logic lives in:
 *   - `./markdown-io.js`, `./ruleset-io.js`, `../state/campaign-sync.js`
 *   - `./markdown-parsers.js` - per-section character / NPC markdown parse
 *   - `../utils/uvttImport.js` - UVTT wall import (loaded lazily to keep
 *     the parser out of the initial bundle)
 *
 * The legacy `importUvttFile` body lived inline in ui-methods.js as one
 * of the last non-delegation handlers. It stays inline here so the
 * dynamic import + toast plumbing is co-located with the other I/O.
 */

import { showImportMarkdownDialog as showImportMarkdownDialogFn, exportCharactersMarkdown as exportCharactersMarkdownFn, exportNPCsMarkdown as exportNPCsMarkdownFn, characterToMarkdown as characterToMarkdownFn, npcToMarkdown as npcToMarkdownFn, importMarkdown as importMarkdownFn } from './markdown-io.js';
import { exportRuleset as exportRulesetFn, importRuleset as importRulesetFn } from './ruleset-io.js';
import { importCampaign as importCampaignFn, syncCampaignToMatrix } from '../state/campaign-sync.js';
import { runWithProgress } from './progress-modal.js';
import { campaignImportError, campaignImportedToast, confirmCampaignImport, importPackFile } from './campaign-import.js';
import { importUvtt } from './maps/uvtt-import.js';
// `exportState` lives under gm-ops because it's the GM-initiated bulk
// serialisation action, not a pure import-export helper.
import { exportState as exportStateFn } from './gm/state-export.js';
import {
  importCharacterFromMarkdown as importCharacterFromMarkdownFn,
  importNPCFromMarkdown as importNPCFromMarkdownFn,
} from './markdown-parsers.js';
import { describeError } from '../utils/errorHandling.js';

export function attachIOMethods(ui) {
  // Full-campaign + markdown export
  ui.exportState = () => exportStateFn(ui);
  ui.importCampaign = async (file) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const problem = campaignImportError(data);
      if (problem) {
        ui._toast(`Campaign import failed: ${problem}`, 'error');
        return;
      }
      if (!(await confirmCampaignImport(ui.state))) return;
      const imported = importCampaignFn(ui.state, data);

      // syncCampaignToMatrix yields (step, label) callbacks; wrap once so
      // runWithProgress sees the (done, detail) shape it expects.
      await runWithProgress([{
        title: 'Importing campaign',
        total: 0, // updated dynamically; runWithProgress accepts setTotal()
        run: async (onUpdate, _setTotal) => {
          let step = 0;
          await syncCampaignToMatrix(ui.state, (_, label) => {
            step += 1;
            onUpdate(step, label);
          });
        },
      }]);
      // Capture the imported state as a Yjs snapshot so reloads see it
      // synchronously from /state instead of waiting for /sync to trickle
      // in the timeline updates.
      const { publishYjsSnapshot } = await import('../state/yjs-snapshot-publish.js');
      await publishYjsSnapshot(ui.state);
      ui.render();
      ui._toast?.(...campaignImportedToast(imported));
    } catch (err) {
      ui._toast?.(describeError('Campaign import failed', err), 'error');
    }
  };
  ui.importPack = (file) => importPackFile(ui, file);
  ui.exportCharactersMarkdown = () => exportCharactersMarkdownFn(ui);
  ui.exportNPCsMarkdown = () => exportNPCsMarkdownFn(ui);
  ui.characterToMarkdown = (character, id) => characterToMarkdownFn(ui, character, id);
  ui.npcToMarkdown = (npc, id) => npcToMarkdownFn(ui, npc, id);

  // Ruleset I/O
  ui.exportRuleset = () => exportRulesetFn(ui);
  ui.importRuleset = (file) => importRulesetFn(ui, file);

  ui.showImportMarkdownDialog = () => showImportMarkdownDialogFn(ui);
  ui.importMarkdown = (content) => importMarkdownFn(ui, content);
  ui.importCharacterFromMarkdown = (section) => importCharacterFromMarkdownFn(ui, section);
  ui.importNPCFromMarkdown = (section) => importNPCFromMarkdownFn(ui, section);

  // UVTT import - non-delegating because the parser is loaded lazily.
  ui.importUvttFile = async (file) => {
    try {
      await importUvtt(ui, file);
    } catch (err) {
      ui._toast?.(describeError('Map file import failed', err), 'error');
    }
  };
}
