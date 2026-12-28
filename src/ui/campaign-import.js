import { confirmTyped } from './confirm-dialogs.jsx';
import { describeError } from '../utils/errorHandling.js';

const COLLECTIONS = [
  ['maps', 'map', 'maps'],
  ['tokens', 'token', 'tokens'],
  ['characters', 'character', 'characters'],
  ['npcs', 'NPC', 'NPCs'],
  ['items', 'item', 'items'],
  ['spells', 'spell', 'spells'],
  ['handouts', 'handout', 'handouts'],
  ['tables', 'table', 'tables'],
  ['pins', 'pin', 'pins'],
  ['clocks', 'clock', 'clocks'],
  ['paths', 'path', 'paths'],
  ['guides', 'guide', 'guides'],
];

export function campaignImportError(data) {
  const looksLikeCampaign = data && typeof data === 'object'
    && (data.vtt_export_type === 'campaign'
      || (data.vtt_export_type === undefined && data.settings && Array.isArray(data.maps)));
  return looksLikeCampaign ? null : 'This file is not a campaign export.';
}

export function campaignReplaceSummary(state) {
  const parts = [];
  for (const [key, one, many] of COLLECTIONS) {
    const count = state[key]?.size ?? 0;
    if (count > 0) parts.push(`${count} ${count === 1 ? one : many}`);
  }
  parts.push('the campaign settings');
  return parts.join(', ');
}

export function campaignImportedToast({ skipped }) {
  if (skipped === 0) return ['Campaign imported successfully', 'success'];
  const entries = skipped === 1 ? '1 entry could not be read and was' : `${skipped} entries could not be read and were`;
  return [`Campaign imported. ${entries} left out.`, 'warn'];
}

export function confirmCampaignImport(state) {
  const message = `Importing replaces everything in this room: ${campaignReplaceSummary(state)}. This can't be undone. Export a backup first if you might want it back.`;
  return new Promise((resolve) => {
    confirmTyped(message, 'REPLACE', () => resolve(true), {
      id: 'campaign-import-confirm',
      title: 'Replace this campaign?',
      confirmText: 'Replace',
      onCancel: () => resolve(false),
    });
  });
}

/** Adds the entries of a pack file to the room, then tells the GM what went in and what was skipped. */
export async function importPackFile(ui, file) {
  try {
    const { readPack, planPackImport, packSummary } = await import('../state/pack-import.js');
    const { pack, problem } = readPack(await file.text());
    if (problem) {
      ui._toast(`Pack import failed: ${problem}`, 'error');
      return;
    }
    const plan = planPackImport(pack, ui.state);
    if (plan.added > 0) await ui.state.importPack(plan);
    ui._toast(packSummary(plan), plan.added > 0 && plan.skipped === 0 ? 'success' : 'warn');
  } catch (err) {
    ui._toast?.(describeError('Pack import failed', err), 'error');
  }
}
