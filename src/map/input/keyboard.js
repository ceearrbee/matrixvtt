
import { moveSelectionBy } from '../actions/move-selection.js';
import { isTypingTarget } from '../../ui/is-typing-target.js';
import { cancelOneShotMapMode } from '../one-shot-mode.js';
import { tokenPlace } from '../token-cycle.js';

const ARROW_DELTAS = {
  ArrowLeft:  { dx: -1, dy: 0 },
  ArrowRight: { dx: 1,  dy: 0 },
  ArrowUp:    { dx: 0,  dy: -1 },
  ArrowDown:  { dx: 0,  dy: 1 },
};

function mapHasFocus(mr) {
  const container = mr.stage?.container?.() ?? mr.canvas;
  if (!container) return true;
  return container.contains(document.activeElement);
}

export function announceOnMap(message) {
  if (typeof document === 'undefined') return;
  let region = document.getElementById('map-live-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'map-live-region';
    region.className = 'sr-only';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    document.body.appendChild(region);
  }
  region.textContent = message;
}

function tokenName(mr, id) {
  return mr.state.tokens.get(id)?.name || 'token';
}

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a press of an arrow key did. The first press of a move also says how to end it. */
function moveResult(mr, selection, { moved, blocked }, first) {
  if (selection.length > 1) return blocked ? `${moved} moved, ${blocked} blocked.` : `${moved} moved.`;
  const [id] = selection;
  if (blocked) return 'A wall is in the way.';
  if (!moved) return `${tokenName(mr, id)} cannot move that way.`;
  const place = tokenPlace(mr.state.tokens.get(id));
  return first ? `${tokenName(mr, id)}, ${place}. Enter keeps it here, Escape takes it back.` : `${capitalize(place)}.`;
}

export function setupKeyboard(mr) {
  const onKeydown = (e) => {
    if (isTypingTarget(document.activeElement)) return;

    if (e.code === 'Space') {
      if (!mr._spaceDown) {
        mr._spaceDown = true;
        const c = mr.stage?.container?.() ?? mr.canvas;
        if (c?.style) c.style.cursor = 'grab';
      }
      return;
    }

    if (e.key === 'Escape') {
      if (cancelOneShotMapMode(mr)) {
        announceOnMap('Mode cancelled.');
        mr.render?.();
        return;
      }
      if (!mr._moveMode && (mr.selectedTokenIds?.size ?? 0) > 0) {
        mr.setSelectedToken(null);
        announceOnMap('Selection cleared.');
        mr.render?.();
      }
      if (mr._moveMode) {
        const origin = mr._moveOrigin;
        mr._moveMode = false;
        mr._moveOrigin = null;
        if (origin && mr.selectedToken) {
          const t = mr.state.tokens.get(mr.selectedToken);
          if (t && (t.col !== origin.col || t.row !== origin.row)) {
            mr.state.updateToken(mr.selectedToken, { ...t, col: origin.col, row: origin.row });
          }
        }
        announceOnMap('Movement cancelled.');
        mr.render?.();
      }
      return;
    }

    if (mr._moveMode && e.key === 'Enter' && mapHasFocus(mr)) {
      e.preventDefault();
      mr._moveMode = false;
      mr._moveOrigin = null;
      announceOnMap('Movement committed.');
      mr.render?.();
      return;
    }

    // The first arrow press arms the move so Escape has an origin to roll
    // back to. M is not the entry point - the measure tool owns that letter
    // at the document level, and both handlers used to fire on one press.
    if (ARROW_DELTAS[e.key] && mr.selectedToken && mapHasFocus(mr)) {
      e.preventDefault();
      const first = !mr._moveMode;
      if (first) {
        const t = mr.state.tokens.get(mr.selectedToken);
        mr._moveMode = true;
        mr._moveOrigin = t ? { col: t.col ?? 0, row: t.row ?? 0 } : null;
      }
      const { dx, dy } = ARROW_DELTAS[e.key];
      const step = e.shiftKey ? 5 : 1;
      const selection = mr.selectedTokenIds?.size > 1 ? [...mr.selectedTokenIds] : [mr.selectedToken];
      moveSelectionBy(mr, selection, dx * step, dy * step).then((result) => {
        announceOnMap(moveResult(mr, selection, result, first));
      });
    }
  };

  const onKeyup = (e) => {
    if (e.code === 'Space') {
      mr._spaceDown = false;
      const c = mr.stage?.container?.() ?? mr.canvas;
      if (c?.style && !mr._isPanning) c.style.cursor = 'default';
    }
  };

  document.addEventListener('keydown', onKeydown);
  document.addEventListener('keyup', onKeyup);
  return () => {
    document.removeEventListener('keydown', onKeydown);
    document.removeEventListener('keyup', onKeyup);
  };
}
