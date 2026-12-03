import { confirmTyped } from './confirm-dialogs.jsx';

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
