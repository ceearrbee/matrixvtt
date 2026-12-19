/**
 * Validate the optional result fields of a ruleset: `dice.outcomes` and
 * `dice.raise`, the per-result texts of a skill, the resist number of a
 * wounds model and the reroll of a resource pool.
 */
import { requireKeys } from './validateCards.js';

function validateBands(dice, errors) {
  if (dice?.target !== undefined && !['at_or_under', 'at_or_over'].includes(dice.target)) {
    errors.push('dice.target must be "at_or_under" or "at_or_over"');
  }
  if (dice?.raise !== undefined && !(dice.raise > 0)) errors.push('dice.raise must be a number above 0');
  if (dice?.outcomes === undefined) return;
  if (!Array.isArray(dice.outcomes)) {
    errors.push('dice.outcomes must be an array');
    return;
  }
  requireKeys(dice.outcomes, 'dice.outcomes', ['key', 'label'], errors);
  dice.outcomes.forEach((band, i) => {
    if (band?.min !== undefined && typeof band.min !== 'number') errors.push(`dice.outcomes[${i}].min must be a number`);
  });
}

function validateSkillResults(ruleset, errors) {
  if (!Array.isArray(ruleset.skills)) return;
  const bands = Array.isArray(ruleset.dice?.outcomes) ? ruleset.dice.outcomes : [];
  const keys = bands.map((b) => b?.key);
  ruleset.skills.forEach((skill, i) => {
    for (const [key, text] of Object.entries(skill?.results ?? {})) {
      if (!keys.includes(key)) errors.push(`skills[${i}].results.${key} is not a key of dice.outcomes`);
      if (typeof text !== 'string') errors.push(`skills[${i}].results.${key} must be a string`);
    }
  });
}

export function validateOutcomes(ruleset, errors) {
  validateBands(ruleset.dice, errors);
  validateSkillResults(ruleset, errors);

  const harm = ruleset.harm_model;
  if (harm?.resist_field) {
    for (const key of ['count_field', 'max_field', 'hit_condition', 'out_condition']) {
      if (!harm[key]) errors.push(`harm_model.${key} is required with resist_field`);
    }
  }

  const sections = ruleset.character_sheet?.sections;
  if (!Array.isArray(sections)) return;
  sections.forEach((s, i) => {
    if (s?.reroll && !s.reroll.label) errors.push(`character_sheet.sections[${i}].reroll.label is required`);
  });
}
