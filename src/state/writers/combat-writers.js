/**
 * Initiative, damage audit log, and AoE templates.
 * All combat-shaped state writes live here.
 */

import { isGM, canWriteInitiative, canDraw, canRemoveMark } from '../reader.js';
import { VTTError, ErrorType } from '../../utils/errorHandling.js';
import { validateTemplate } from '../../utils/schemas/content.js';

function requireGM(sm, action) {
  if (!isGM(sm)) throw new VTTError(ErrorType.PERMISSION, `Only the GM can ${action}.`);
}

export async function updateInitiative(sm, init) {
  if (!canWriteInitiative(sm, sm.initiative, init)) {
    throw new VTTError(ErrorType.PERMISSION, 'Only the GM can change that. You can end your own turn and edit your own roll.');
  }
  sm.yjs.initiativeMap.set('', init);
}

export async function clearInitiative(sm) {
  requireGM(sm, 'clear initiative');
  const empty = { active: false, round: 0, current_index: 0, order: [] };
  sm.yjs.initiativeMap.set('', empty);
}

const DAMAGE_LOG_CAP = 100;

export function recordDamage(sm, entry) {
  if (!entry || typeof entry !== 'object') return;
  const record = {
    ts: entry.ts ?? Date.now(),
    actor: entry.actor ?? null,
    target_id: entry.target_id ?? null,
    target_name: entry.target_name ?? null,
    delta: typeof entry.delta === 'number' ? entry.delta : 0,
    kind: entry.kind ?? 'damage',
    source: entry.source ?? null,
  };
  sm.damageLog.push(record);
  if (sm.damageLog.length > DAMAGE_LOG_CAP) {
    sm.damageLog.splice(0, sm.damageLog.length - DAMAGE_LOG_CAP);
  }
}

export async function addTemplate(sm, template) {
  if (!canDraw(sm)) throw new VTTError(ErrorType.PERMISSION, 'The GM has turned off player drawing.');
  if (!template?.id) throw new Error('Template must have id');
  const existing = sm.yjs.templatesMap.get(template.id);
  if (existing && !canRemoveMark(sm, existing)) {
    throw new VTTError(ErrorType.PERMISSION, 'You can only overwrite your own templates.');
  }
  validateTemplate(template);
  sm.yjs.templatesMap.set(template.id, { ...template, author_id: sm.widgetManager?.userId });
}

export async function removeTemplate(sm, id) {
  const existing = sm.yjs.templatesMap.get(id);
  if (!existing) return;
  if (!canRemoveMark(sm, existing)) {
    throw new VTTError(ErrorType.PERMISSION, 'You can only remove your own templates.');
  }
  sm.yjs.templatesMap.delete(id);
}
