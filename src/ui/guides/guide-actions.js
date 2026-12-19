/** What a person does in a guide: roll a check, move on, and the GM's start and stop. */
import { VTT_EVENTS, LOG_KINDS } from '../../utils/constants.js';
import { esc } from '../../utils/domHelpers.js';
import { checkMargin } from '../../engine/outcomes.js';
import { advance, checkTarget, fieldPatch, progressKey, resolveBand } from '../../engine/guide-runner.js';
import { guidesSignal, guideProgressSignal } from '../../state/signals.js';
import { showErrorNotification } from '../../utils/errorHandling.js';
import { fireFormulaRoll } from '../dice-helpers.js';
import { tickClockAndLog } from '../clocks/clock-actions.js';
import { signedInUserId } from '../member-name.js';
import { validGuides } from './guide-view.js';

/** The sheet a check acts on: the selected one, or else one this user may edit. */
export function actingCharacter(state) {
  const selected = state.getCurrentCharacter();
  if (selected && state.canEditEntity(selected)) return selected;
  return [...state.characters.values()].find((c) => state.canEditEntity(c)) ?? null;
}

// The roll goes out through the normal dice path (log, chat, tray); its total comes back on that event.
function rollTotal(ui, formula, label) {
  let total = null;
  const grab = (e) => { total = e.detail.total; };
  window.addEventListener(VTT_EVENTS.DICE_ROLL_RESULT, grab);
  const rolled = fireFormulaRoll(ui, formula, label);
  window.removeEventListener(VTT_EVENTS.DICE_ROLL_RESULT, grab);
  return rolled ? total : null;
}

async function applyEffects(ui, character, effects) {
  const { patch, skipped } = fieldPatch(character, effects);
  if (Object.keys(patch).length > 0) await ui.patchEntity(character.id, patch);
  if (skipped.length > 0) ui._toast?.(`No number on the sheet for ${skipped.join(', ')}.`, 'warn');
  // Clocks are the GM's to tick, so a player's result leaves them for the GM.
  if (!ui.state.isGM()) return;
  for (const effect of effects) if (effect.clock_id !== undefined) await tickClockAndLog(ui, effect.clock_id, effect.delta);
}

/**
 * Roll one check, find its band, apply the band's effects.
 * @returns {Promise<{ total: number, target: number, margin: number, text: string } | null>} null when nothing was rolled
 */
export async function rollCheck(ui, check) {
  const character = actingCharacter(ui.state);
  const found = checkTarget(check, character);
  if (!found) {
    ui._toast?.(`${check.label} needs a character with ${check.field}.`, 'warn');
    return null;
  }
  const ruleset = ui.state.settings?.systemConfig;
  const total = rollTotal(ui, ruleset?.dice?.check ?? '1d20', `${check.label}, target ${found.target}`);
  if (total === null) return null;
  const margin = checkMargin(ruleset, total, found.target);
  const band = resolveBand(check.bands, margin);
  if (band) {
    ui._log(LOG_KINDS.SCENE, `<b>${esc(check.label)}</b> ${esc(band.text)}`);
    ui.chat?._send(`**${check.label}** - ${band.text}`);
    try {
      await applyEffects(ui, character, band.effects);
    } catch (err) {
      showErrorNotification(err);
    }
  }
  return { total, target: found.target, margin, text: band?.text ?? '' };
}

/** Continue, or a choice's goto beat: write this user's next position. */
export async function moveGuide(ui, guide, position, gotoId) {
  try {
    await ui.state.setGuideProgress(progressKey(guide, signedInUserId(ui)), advance(guide, position, gotoId));
  } catch (err) {
    showErrorNotification(err);
  }
}

async function setRoomActive(ui, guide, active) {
  const room = guideProgressSignal.value.get(guide.id) ?? { beat_id: guide.beats[0].id, done: [], active };
  await ui.state.setGuideProgress(guide.id, { ...room, active });
}

/** One guide runs at a time, so Start switches off whichever was on. Resumes where it stopped. */
export async function startGuide(ui, guide) {
  try {
    for (const other of validGuides(guidesSignal.value).values()) {
      if (other.id !== guide.id && guideProgressSignal.value.get(other.id)?.active) await setRoomActive(ui, other, false);
    }
    await setRoomActive(ui, guide, true);
  } catch (err) {
    showErrorNotification(err);
  }
}

export async function stopGuide(ui, guide) {
  try {
    await setRoomActive(ui, guide, false);
  } catch (err) {
    showErrorNotification(err);
  }
}
