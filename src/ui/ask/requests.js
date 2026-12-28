/**
 * Rolls the GM asked for. A check is named as `source:key`, such as
 * `skills:stealth`. Nothing is stored: the story holds the requests and the answers.
 */
import { ACTION_TYPES } from '../../utils/constants.js';
import { rollVisibilitySignal } from '../../state/ui-signals.js';
import { rollSave } from '../dice-helpers.js';
import { resolveGroup } from '../play-actions/sources.js';

export const CHECK_GROUPS = [{ source: 'attributes', label: 'Attributes' }, { source: 'skills', label: 'Skills' }, { source: 'saves', label: 'Saves' }];

const rulesetOf = (state) => state.settings?.systemConfig;
const rollsUnder = (ruleset) => ruleset?.dice?.target === 'at_or_under';

/** Whether the GM sets a target. Result bands and roll-under systems judge a roll by their own numbers. */
export const takesTarget = (ruleset) => !ruleset?.dice?.outcomes && !rollsUnder(ruleset);

/** The checks of one kind that this character can roll. */
export const checksOf = (state, character, source) => resolveGroup({ source }, { character, state, ruleset: rulesetOf(state) });

/** Null too without a character: the story can hold a request for one who is deleted, or not loaded yet. */
export function findCheck(state, character, check = '') {
  if (!character) return null;
  const [source, key] = check.split(/:(.*)/);
  const item = checksOf(state, character, source).find((c) => c.key === key);
  return item ? { source, label: item.label, value: item.value ?? item.bonus } : null;
}

/**
 * The newest request that names this character, or null once they answered it.
 * @param {Array<Record<string, any>>} activityLog newest first
 */
export function openRequestFor(activityLog, characterId) {
  const answered = new Set();
  for (const { action, answer = action } of activityLog) {
    if (answer?.character_id === characterId) answered.add(answer.request_id);
    if (action?.type !== ACTION_TYPES.REQUEST || !action.character_ids?.includes(characterId)) continue;
    return answered.has(action.action_id) ? null : action;
  }
  return null;
}

/** Rolls the check for this character as the answer to `request`. */
export function answerRequest(ui, request, character) {
  const check = findCheck(ui.state, character, request.check);
  if (!check) return ui._toast(`${character.name} has nothing to roll for this. Roll the dice yourself and tell the GM.`, 'warn');
  const saves = (...args) => rollSave(ui, ...args);
  const roll = { attributes: ui.rollAttributeCheck, skills: ui.rollSkillCheck, saves }[check.source];
  return roll(check.label, check.value, character, '', {
    request: rollsUnder(rulesetOf(ui.state)) ? { ...request, target: check.value } : request,
    // The GM asked, so a roll kept to oneself still reaches the GM.
    visibility: rollVisibilitySignal.value === 'self' ? 'hidden' : undefined,
  });
}
