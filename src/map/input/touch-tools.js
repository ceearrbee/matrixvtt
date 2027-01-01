/**
 * Touch input handlers for map tools, one-shot modes, token tap selection,
 * and long-press context menus.
 */
import { pendingPlacementSignal } from '../../state/signals.js';
import { measuredSignal } from '../../state/ui-signals.js';
import { moveMeasure } from './measure.js';
import { strokeUpdate, strokeCancel, strokeIsActive } from './strokes.js';
import { awaitsSecondTap, forgetFirstTap, takeFirstTap } from './two-taps.js';
import { isFogBrushTool, extendFogBrush, cancelFogBrush } from '../actions/fog-brush.js';

const LONG_PRESS_MS = 500;
const TOUCH_TOLERANCE_PX = 10;

function createLongPressTracker(mr, { worldCoords, dispatchContextMenu, onTrigger }) {
  let timer = null;
  let start = null;

  const cancel = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    start = null;
  };

  return {
    cancel,
    onTouchStart(e) {
      if (e.evt?.touches?.length !== 1) { cancel(); return; }
      const t = e.evt.touches[0];
      start = { clientX: t.clientX, clientY: t.clientY };
      timer = setTimeout(() => {
        const { x, y } = worldCoords(mr, e);
        onTrigger?.();
        dispatchContextMenu(mr, start.clientX, start.clientY, x, y);
        cancel();
      }, LONG_PRESS_MS);
    },
    onTouchMove(e) {
      if (!start) return;
      const t = e.evt?.touches?.[0];
      if (!t) return;
      if (Math.hypot(t.clientX - start.clientX, t.clientY - start.clientY) > TOUCH_TOLERANCE_PX) {
        cancel();
      }
    },
    onEnd: cancel,
  };
}

function resolveTouchMode(mr) {
  if (mr.areaSelectionMode) return 'area';
  if (pendingPlacementSignal.value || mr._facingModeTokenId || mr._pingMode) return 'one-shot';
  if ((mr.activeTool ?? 'pointer') !== 'pointer') return 'tool';
  return 'pan';
}

function cancelActiveToolState(mr) {
  // A pinch to see more of the map leaves the line, which Add point then takes up again.
  if (mr.activeTool === 'measure' && awaitsSecondTap()) measuredSignal.value = true;
  if (strokeIsActive()) strokeCancel();
  forgetFirstTap();
  if (mr._fogBrush) cancelFogBrush(mr);
  if (mr.areaSelectionStart) {
    mr.areaSelectionStart = null;
    mr.areaSelectionCurrent = null;
    mr.render?.();
  }
}

export function setupTouchTools(mr, {
  worldCoords,
  dispatchContextMenu,
  startToolAction,
  finalizeToolAction,
  handleTapAction,
  pressMapAt,
}) {
  const stage = mr.stage;
  if (!stage) return () => {};

  let activeTouch = null;
  const longPress = createLongPressTracker(mr, {
    worldCoords,
    dispatchContextMenu,
    onTrigger: () => {
      if (activeTouch) activeTouch.longPressFired = true;
      cancelActiveToolState(mr);
    },
  });

  const onTouchStart = (e) => {
    longPress.onTouchStart(e);
    const touches = e.evt?.touches;
    if (!touches || touches.length !== 1) {
      activeTouch = null;
      cancelActiveToolState(mr);
      return;
    }
    const t = touches[0];
    const mode = resolveTouchMode(mr);
    activeTouch = {
      clientX: t.clientX,
      clientY: t.clientY,
      moved: false,
      mode,
      longPressFired: false,
    };
    const { x, y } = worldCoords(mr, e);
    if (mode === 'area') {
      if (!awaitsSecondTap()) mr.areaSelectionStart = { x, y };
      mr.areaSelectionCurrent = { x, y };
      mr.render?.();
    } else if (mode === 'tool' && !awaitsSecondTap()) {
      startToolAction(mr, x, y);
    }
  };

  const onTouchMove = (e) => {
    longPress.onTouchMove(e);
    if (!activeTouch || e.evt?.touches?.length !== 1) return;
    const t = e.evt.touches[0];
    if (Math.hypot(t.clientX - activeTouch.clientX, t.clientY - activeTouch.clientY) > TOUCH_TOLERANCE_PX) {
      activeTouch.moved = true;
    }
    if (activeTouch.mode === 'area' && mr.areaSelectionMode && mr.areaSelectionStart) {
      mr.areaSelectionCurrent = worldCoords(mr, e);
      mr.requestRender?.();
      return;
    }
    if (activeTouch.mode === 'tool' && strokeIsActive()) {
      const { x, y } = worldCoords(mr, e);
      if (mr.activeTool === 'measure') moveMeasure(mr, { x, y });
      strokeUpdate({ x, y }, { track: mr.activeTool === 'pencil' });
      if (isFogBrushTool(mr.activeTool)) extendFogBrush(mr, x, y);
      mr.requestRender?.();
    }
  };

  const onTouchEnd = async (e) => {
    longPress.onEnd();
    const touchState = activeTouch;
    activeTouch = null;
    if (!touchState || touchState.longPressFired) return;
    // The mouse events a browser adds after a tap would count as the second one, or press
    // what appears under the finger. After a plain tap they stay, because they close open menus.
    if (touchState.mode !== 'pan' && e.evt?.cancelable) e.evt.preventDefault();
    const second = awaitsSecondTap();

    if (touchState.mode === 'area' && mr.areaSelectionMode && mr.areaSelectionStart) {
      if (takeFirstTap(mr, touchState.moved)) return;
      await mr.completeAreaSelection?.();
      const c = mr.stage?.container?.();
      if (c?.style) c.style.cursor = 'default';
      return;
    }
    if (touchState.mode === 'tool' && strokeIsActive()) {
      const { x, y } = worldCoords(mr, e);
      strokeUpdate({ x, y }, { track: mr.activeTool === 'pencil' });
      if (takeFirstTap(mr, touchState.moved)) return;
      await finalizeToolAction(mr, second);
      return;
    }
    if (!touchState.moved && !mr.isDragging && (touchState.mode === 'one-shot' || touchState.mode === 'pan')) {
      const { x, y } = worldCoords(mr, e);
      if (touchState.mode === 'pan' && pressMapAt(mr, x, y, touchState.clientX, touchState.clientY)) {
        // The mouse events that follow a tap would close the menu again.
        if (e.evt?.cancelable) e.evt.preventDefault();
        return;
      }
      mr._suppressNextClick = true;
      await handleTapAction(mr, x, y);
    }
  };

  const onTouchCancel = () => {
    longPress.cancel();
    activeTouch = null;
    cancelActiveToolState(mr);
  };

  stage.on('touchstart.tools', onTouchStart);
  stage.on('touchmove.tools', onTouchMove);
  stage.on('touchend.tools', onTouchEnd);
  stage.on('touchcancel.tools', onTouchCancel);

  return () => {
    longPress.cancel();
    activeTouch = null;
    stage.off('touchstart.tools touchmove.tools touchend.tools touchcancel.tools');
  };
}
