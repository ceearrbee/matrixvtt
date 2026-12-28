import { pendingPlacementSignal } from '../state/signals.js';
import { oneShotMapModeSignal, gridCalibrationSignal } from '../state/ui-signals.js';
import { MARQUEE_MODES } from '../utils/ui-constants.js';
import { strokeCancel } from './input/strokes.js';

const AREA_PROMPTS = {
  [MARQUEE_MODES.REVEAL]: { kind: 'area-reveal', prompt: 'Drag, or tap two corners, to reveal fog' },
  [MARQUEE_MODES.HIDE]:   { kind: 'area-hide',   prompt: 'Drag, or tap two corners, to hide fog' },
  [MARQUEE_MODES.SELECT]: { kind: 'area-select', prompt: 'Drag, or tap two corners, to select tokens' },
};

export function getActiveOneShotPrompt(pending, mode) {
  if (pending?.kind === 'new-token') return { kind: 'new-token', prompt: 'Click map to place token' };
  if (pending?.kind === 'move-token') return { kind: 'move-token', prompt: `Tap where ${pending.name || 'the token'} goes` };
  if (pending?.kind === 'item-token') return { kind: 'item-token', prompt: 'Click map to drop item' };
  if (mode?.kind === 'ping') return { kind: 'ping', prompt: 'Click map to ping' };
  if (mode?.kind === 'facing') return { kind: 'facing', prompt: 'Click direction to set facing' };
  if (mode?.kind === 'stroke') return { kind: 'stroke', prompt: 'Tap where it ends' };
  if (mode?.second) return { kind: 'area-corner', prompt: 'Tap the opposite corner' };
  if (mode?.kind === 'area') return AREA_PROMPTS[mode.mode] || null;
  return null;
}

export function clearPingMode(mr) {
  if (mr) mr._pingMode = false;
  if (oneShotMapModeSignal.value?.kind === 'ping') {
    oneShotMapModeSignal.value = null;
  }
}

function resolveRenderer(target) {
  if (!target) return null;
  return target.mapRenderer !== undefined ? target.mapRenderer : target;
}

export function cancelOneShotMapMode(target) {
  const mr = resolveRenderer(target);
  const wasActive = Boolean(
    pendingPlacementSignal.value
    || oneShotMapModeSignal.value
    || mr?._pingMode
    || mr?._facingModeTokenId
    || mr?.areaSelectionMode
    || gridCalibrationSignal.value,
  );
  if (!wasActive) return false;

  pendingPlacementSignal.value = null;
  oneShotMapModeSignal.value = null;
  gridCalibrationSignal.value = null;
  strokeCancel();
  if (mr) {
    mr._pingMode = false;
    if (mr._facingModeTokenId) {
      mr._exitFacingMode?.();
      mr._facingModeTokenId = null;
    }
    if (mr.areaSelectionMode) {
      mr.cancelAreaSelection?.();
      mr.areaSelectionMode = null;
      mr.areaSelectionStart = null;
      mr.areaSelectionCurrent = null;
    }
    const c = mr.stage?.container?.() ?? mr.canvas;
    if (c?.style) c.style.cursor = 'default';
    mr.setTool?.('pointer');
  }
  return true;
}
