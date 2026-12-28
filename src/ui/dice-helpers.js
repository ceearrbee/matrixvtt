/**
 * Dice rolling helpers for checks, saves, and NPC actions.
 *
 * All functions receive the UIController instance as `ui`.
 */

import { esc } from '../utils/domHelpers.js';
import { LOG_KINDS, VTT_EVENTS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { rollVisibilitySignal } from '../state/ui-signals.js';
import { checkResult, settleRoll } from '../engine/outcomes.js';

/**
 * The composer's `mod` field, as a number. The single reader of that
 * input: every quick-roll path goes through here so a value typed into
 * it cannot be silently dropped, which is what rollDice, advantage and
 * disadvantage all used to do by passing a literal 0.
 */
export function currentDiceModifier() {
  const input = /** @type {HTMLInputElement | null} */ (document.getElementById('dice-modifier'));
  const parsed = parseInt(input?.value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * The typed modifier for a check or attack rolled with `template`, and its
 * name for the result. Zero when the template has no place for a bonus.
 */
export function typedModifier(template) {
  const value = /\{(bonus|mod)\}/.test(template) ? currentDiceModifier() : 0;
  return { value, name: value ? `mod ${value > 0 ? '+' : ''}${value}` : '' };
}

/**
 * Roll `dice` with the composer's modifier: a face ("d20") or notation
 * ("4dF"). Without it, the face the strip shows as active.
 */
export function handleDiceRoll(ui, dice = '') {
  const diceType = dice || document.querySelector('[data-dice].dbt--active')?.getAttribute('data-dice');
  if (!diceType) return;
  const mod = currentDiceModifier();
  if (/^d\d+$/.test(diceType)) return fireRoll(ui, parseInt(diceType.slice(1)), mod, '');
  fireFormulaRoll(ui, expandFormula(ui, `${diceType}+{mod}`, { mod }), '');
}

/** `asked` holds the GM's request this check answers, as `fireFormulaRoll` takes it. */
export function rollAttributeCheck(ui, label, value, character = ui?.state?.getCurrentCharacter?.(), note = '', asked = {}) {
  const baseMod = ui._calcModifier(value) ?? 0;
  const template = getRollFormula(ui, 'attribute');
  const { extra, sources } = extraModifiers(ui, character, template);
  const mod = baseMod + extra;
  const formula = expandFormula(ui, template, { bonus: mod, mod, score: value });
  fireFormulaRoll(ui, formula, formatRollLabel(`${label} check`, sources), { characterId: character?.id, note, ...asked });
}

export function rollSkillCheck(ui, skill, bonus, character = ui?.state?.getCurrentCharacter?.(), note = '', asked = {}) {
  const template = getRollFormula(ui, 'skill');
  const { extra, sources } = extraModifiers(ui, character, template);
  const total = bonus + extra;
  const formula = expandFormula(ui, template, { bonus: total, mod: total, score: total });
  const texts = ui.state?.settings?.systemConfig?.skills?.find((s) => s.label === skill)?.results;
  fireFormulaRoll(ui, formula, formatRollLabel(skill.replace(/_/g, ' ') + ' check', sources), { characterId: character?.id, note, texts, ...asked });
}

/** `label` names the save, as in "Dexterity save". */
export function rollSave(ui, label, value, character, note = '', asked = {}) {
  const template = getRollFormula(ui, 'save');
  const { extra, sources } = extraModifiers(ui, character, template);
  const bonus = value + extra;
  const formula = expandFormula(ui, template, { bonus, mod: bonus, score: bonus });
  fireFormulaRoll(ui, formula, formatRollLabel(label, sources), { characterId: character?.id, note, ...asked });
}

/**
 * Reads pending_modifiers off the character, sums their
 * values, clears the array via updateCharacter, and returns {extra,
 * sources}. Returns {0, []} when there is no character or the
 * stack is empty - so callers don't need to guard.
 */
function consumePendingModifiers(ui, character) {
  const stack = character && Array.isArray(character.pending_modifiers)
    ? character.pending_modifiers : [];
  if (stack.length === 0) return { extra: 0, sources: [] };
  const extra = stack.reduce((sum, m) => sum + (Number(m?.value) || 0), 0);
  const sources = stack.map((m) => m?.source).filter(Boolean);
  ui?.patchEntity?.(character.id, { pending_modifiers: [] });
  return { extra, sources };
}

/** What a check adds to its own bonus: the waiting modifiers and the typed one. */
function extraModifiers(ui, character, template) {
  const { extra, sources } = consumePendingModifiers(ui, character);
  const typed = typedModifier(template);
  return { extra: extra + typed.value, sources: [...sources, typed.name].filter(Boolean) };
}

function formatRollLabel(base, sources) {
  return sources.length === 0 ? base : `${base} (${sources.join(', ')})`;
}

export function rollNPCAction(ui, npcId, actionIndex, field = 'actions') {
  const npc = ui.state.npcs.get(npcId);
  if (!npc) return;
  const action = npc[field]?.[actionIndex];
  if (!action) return;

  if (action.attack_bonus !== undefined || action.damage) {
    let attackerTokenId = null;
    for (const [tid, t] of ui.state.tokens.entries()) {
      if (t.sheet_id === npcId || t.character_id === npcId) {
        attackerTokenId = tid;
        break;
      }
    }
    if (attackerTokenId) {
      ui._showAttackModal(attackerTokenId, {
        name: action.name,
        attack_bonus: action.attack_bonus,
        attack_die: action.attack_die,
        damage: action.damage,
        damage_type: action.damage_type
      });
      return;
    }
  }

  ui._log(LOG_KINDS.COMBAT, `${esc(npc.name)} uses <b>${esc(action.name)}</b>.`);
  if (ui.chat) {
    ui.chat.announceMessage(`${npc.name} uses ${action.name}: ${action.description || ''}`);
  }
}

/**
 * @param {'attribute'|'skill'|'save'|'initiative'|'attack'} type
 */
export function getRollFormula(ui, type) {
  const rolls = ui.state.settings.systemConfig?.rolls;
  const defaults = { attribute: '1d20+{mod}', skill: '1d20+{bonus}', save: '1d20+{bonus}', initiative: '1d20+{bonus}', attack: '1d20+{bonus}' };
  return rolls?.[type] ?? defaults[type] ?? '1d20+{bonus}';
}

/**
 * Fill a roll template. A token after `+` or `-` takes its sign into
 * that operator, so `4dF+{bonus}` with -2 reads `4dF-2` and with 0
 * reads `4dF`. A bare token, such as the pool size in `{bonus}d6`, is
 * written as a plain number.
 */
export function expandFormula(ui, template, ctx) {
  const values = {
    bonus: ctx.bonus ?? 0,
    mod: ctx.mod ?? 0,
    score: ctx.score ?? 10,
    pips: ctx.pips ?? 0,
  };
  return template.replace(/([+-]?)\{(bonus|mod|score|pips)\}/g, (_match, sign, key) => {
    const value = Math.round(values[key]);
    if (!sign) return String(value);
    const signed = sign === '-' ? -value : value;
    if (signed === 0) return '';
    return signed > 0 ? `+${signed}` : `${signed}`;
  });
}

/**
 * A check's result under the ruleset. `total` is the one that counts, which
 * a reroll or a point spent later can change.
 */
function judgeCheck(ui, check, label, result, visibility) {
  const { best, texts, note, spent, request } = check;
  const ruleset = ui.state?.settings?.systemConfig;
  const { total, stands, outcome } = settleRoll(ruleset, { total: result.result, rolls: result.rolls }, best);
  const shown = check.unjudged && !outcome?.final ? null : outcome;
  // A quiet roll does not tell the others how it went.
  const asked = request && visibility === 'public' ? checkResult(ruleset, total, { target: request.target, outcome }) : '';
  const stake = asked === 'failure' && request.stake && `At stake: ${request.stake}.`;
  const change = best !== undefined && (stands ? `the total stays ${total}` : `the new total is ${total}`);
  return {
    label: [label, spent, shown ? shown.label.charAt(0).toLowerCase() + shown.label.slice(1) : asked, change, note].filter(Boolean).join(', '),
    text: [shown && texts?.[shown.key], stake].filter(Boolean).join(' '),
    check: { ...check, label, total, final: outcome?.final === true },
  };
}

/**
 * Roll a pre-expanded dice formula and dispatch the result event.
 * @param {any} ui
 * @param {string} formula
 * @param {string} label
 * @param {{ characterId?: string, note?: string, texts?: Record<string, string>, unjudged?: boolean,
 *   best?: number, spent?: string, visibility?: string, request?: Record<string, any> }} [check] set for a character's check.
 *   `unjudged` means the target is not known; `best` and `spent` belong to a reroll.
 *   `request` is the GM's request that this roll answers.
 * @param {string} [characterId] who the roll is for, when that is not the selected character
 */
export function fireFormulaRoll(ui, formula, label, check = undefined, characterId = undefined) {
  let result;
  try {
    result = ui.diceRoller.roll(formula);
  } catch (err) {
    logger.error('DiceHelpers', `Failed to roll formula "${formula}":`, err.message);
    ui._toast(`Couldn't roll "${formula}". Try 1d20+5 or 2d6.`, 'error');
    return false;
  }
  ui._lastRolledFormula = formula;
  const visibility = check?.visibility ?? rollVisibilitySignal.value;
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, {
    detail: {
      expression: `${result.formula}`,
      results: result.rolls,
      modifiers: result.modifier,
      total: result.result,
      visibility,
      characterId,
      ...(check ? judgeCheck(ui, check, label, result, visibility) : { label }),
    }
  }));
  return true;
}

/** Rolls for a character through the normal dice path (log, chat, tray) and gives the total, or null when the formula is no good. */
export function rollTotal(ui, formula, label, characterId) {
  let total = null;
  const grab = (e) => { total = e.detail.total; };
  window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, grab);
  fireFormulaRoll(ui, formula, label, undefined, characterId);
  window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, grab);
  return total;
}

/**
 * Resolve the ruleset-declared roll template for `key` ('advantage' /
 * 'disadvantage' / etc.), replacing the `{bonus}` placeholder with the
 * numeric modifier. Falls back to the classic d20 expression when the
 * ruleset doesn't declare the template.
 *
 * Substituting into the template rather than hard-coding `2d20kh1` means
 * homebrew or non-d20 rulesets that redefine advantage (e.g.
 * `"advantage": "3d6kh1+{bonus}"`) roll according to their own rules.
 */
function _rollTemplate(ui, key, fallback, modifier) {
  const rolls = ui.state.settings?.systemConfig?.rolls ?? {};
  const template = rolls[key] ?? fallback;
  // Templates are written both ways: "2d20kh1+{bonus}" puts the operator
  // in the template, "2d20kh1{bonus}" leaves it to the value. Consume a
  // leading +/- so either spelling yields one operator. Signing the
  // value into "+{bonus}" produced "2d20kh1++2", which threw and left
  // fireFormulaRoll's catch rolling a plain 1d20 in its place.
  return template.replace(/([+-]?)\{bonus\}/g, (_match, sign) => {
    const value = sign === '-' ? -modifier : modifier;
    return value >= 0 ? `+${value}` : `${value}`;
  });
}

/** Roll the ruleset's `advantage` template and dispatch vtt:dice-roll-result */
export function fireAdvantageRoll(ui, modifier, label = '') {
  const expression = _rollTemplate(ui, 'advantage', '2d20kh1+{bonus}', modifier);
  fireFormulaRoll(ui, expression, label || 'Advantage');
}

/** Roll the ruleset's `disadvantage` template and dispatch vtt:dice-roll-result */
export function fireDisadvantageRoll(ui, modifier, label = '') {
  const expression = _rollTemplate(ui, 'disadvantage', '2d20kl1+{bonus}', modifier);
  fireFormulaRoll(ui, expression, label || 'Disadvantage');
}

/** Roll 1dN+modifier and dispatch vtt:dice-roll-result */
export function fireRoll(ui, sides, modifier, label) {
  const roll = Math.floor(Math.random() * sides) + 1;
  const total = roll + modifier;
  const modStr = modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';
  const expression = `1d${sides}${modStr}`;
  ui._lastRolledFormula = expression;
  window.dispatchEvent(new CustomEvent(VTT_EVENTS.DICE_ROLL_RESULT, {
    detail: {
      expression,
      results: [roll],
      modifiers: modifier,
      total,
      label,
      visibility: rollVisibilitySignal.value
    }
  }));
}
