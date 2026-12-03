/**
 * Konva action-float layer: "-8", "+5" or "miss" rising over a token for
 * 1.2 s when a live combat result arrives.
 *
 * A fixed pool of Konva.Text nodes is built once and reused round-robin, and
 * one shared Konva.Animation moves the active ones, so a float allocates no
 * Konva objects. Under reduced motion the text appears in place, never moves,
 * and is hidden after the same delay.
 */

import Konva from 'konva';
import { ACTION_TYPES, ATTACK_OUTCOMES } from '../../utils/constants.js';
import { HP_COLORS, MAP_COLORS } from '../../utils/ui-constants.js';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { TOKEN_LABEL_FONT } from '../theme-colors.js';

export const FLOAT_LIFETIME_MS = 1200;
export const FLOAT_DRIFT_PX = 28;
export const FLOAT_POOL_SIZE = 8;

const FADE_START = 0.6;
const FONT_SIZE = 20;
const OUTLINE_PX = 3;

function hpFloat(action, sign, privateText, colorKey, showNumber) {
  const amount = Math.round(Math.abs(action.delta));
  if (!Number.isFinite(amount) || amount === 0) return null;
  const text = showNumber ? `${sign}${amount}` : privateText;
  return { text, colorKey, tokenId: action.target_token_id };
}

/**
 * The float for one vtt_action, or null when it has no map result. A hit
 * attack has none because the damage event that follows carries the number
 * that was actually applied. `showNumber` is false when the viewer may not
 * see the target's HP.
 * @param {any} action  validated vtt_action payload
 * @param {{ showNumber?: boolean }} [options]
 * @returns {{ text: string, colorKey: string, tokenId: string } | null}
 */
export function actionFloatFor(action, { showNumber = true } = {}) {
  const tokenId = action?.target_token_id;
  if (!tokenId) return null;
  if (action.type === ACTION_TYPES.ATTACK) {
    const missed = action.outcome === ATTACK_OUTCOMES.MISS || action.outcome === ATTACK_OUTCOMES.FUMBLE;
    return missed ? { text: 'miss', colorKey: 'NEUTRAL', tokenId } : null;
  }
  if (action.type === ACTION_TYPES.DAMAGE) return hpFloat(action, '-', 'hit', 'DANGER', showNumber);
  if (action.type === ACTION_TYPES.HEAL) return hpFloat(action, '+', 'healed', 'GOOD', showNumber);
  return null;
}

/**
 * Where a float is `elapsedMs` into its life: pixels risen and opacity.
 * It rises with ease-out and holds full opacity for the first 60 percent.
 */
export function floatFrame(elapsedMs) {
  const t = Math.min(Math.max(elapsedMs / FLOAT_LIFETIME_MS, 0), 1);
  const rise = FLOAT_DRIFT_PX * (1 - (1 - t) * (1 - t));
  const opacity = t <= FADE_START ? 1 : 1 - (t - FADE_START) / (1 - FADE_START);
  return { rise, opacity };
}

function createPoolNode() {
  return new Konva.Text({
    visible: false,
    listening: false,
    fontSize: FONT_SIZE,
    fontStyle: 'bold',
    // The outline keeps the number readable over any map image.
    stroke: MAP_COLORS.OUTLINE,
    strokeWidth: OUTLINE_PX,
    fillAfterStrokeEnabled: true,
    lineJoin: 'round',
  });
}

export function createActionFloatsLayer(stage, mr) {
  const layer = new Konva.Layer({ listening: false });
  stage.add(layer);

  const slots = [];
  for (let i = 0; i < FLOAT_POOL_SIZE; i += 1) {
    const node = createPoolNode();
    layer.add(node);
    slots.push({ node, timer: null, startedAt: 0, baseY: 0, scale: 1, drifts: false });
  }
  let next = 0;

  function hide(slot) {
    clearTimeout(slot.timer);
    slot.timer = null;
    slot.drifts = false;
    slot.node.visible(false);
  }

  const animation = new Konva.Animation(() => {
    const now = Date.now();
    let moving = false;
    for (const slot of slots) {
      if (!slot.drifts) continue;
      const { rise, opacity } = floatFrame(now - slot.startedAt);
      slot.node.y(slot.baseY - rise * slot.scale);
      slot.node.opacity(opacity);
      moving = true;
    }
    if (!moving) animation.stop();
    return moving;
  }, layer);

  /** Show `text` with its bottom edge centred on (x, y), in map pixels. */
  function addFloat(x, y, text, colorKey) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !text) return;
    const slot = slots[next];
    next = (next + 1) % slots.length;
    hide(slot);

    const { node } = slot;
    const scale = 1 / (mr?.zoom || 1);
    node.fontFamily(mr?._colors?.labelFont || TOKEN_LABEL_FONT);
    node.text(text);
    // A neutral float sits under the same black outline as token labels, so
    // it takes the label ink: the theme's inverse text.
    node.fill(HP_COLORS[colorKey] ?? mr?._colors?.textInverse ?? MAP_COLORS.INK);
    node.scale({ x: scale, y: scale });
    node.offset({ x: node.width() / 2, y: node.height() });
    node.position({ x, y });
    node.opacity(1);
    node.visible(true);

    slot.startedAt = Date.now();
    slot.baseY = y;
    slot.scale = scale;
    slot.drifts = !prefersReducedMotion();
    slot.timer = setTimeout(() => {
      hide(slot);
      layer.batchDraw();
    }, FLOAT_LIFETIME_MS);

    if (slot.drifts && !animation.isRunning()) animation.start();
    layer.batchDraw();
  }

  function destroy() {
    animation.stop();
    for (const slot of slots) clearTimeout(slot.timer);
    layer.destroy();
  }

  return { layer, addFloat, destroy };
}
