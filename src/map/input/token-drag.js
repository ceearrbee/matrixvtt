/**
 * Konva-native token drag + preview.
 *
 * Each token's Konva.Group has `draggable: true` when the viewer can
 * move it. `dragmove` records the cell under the pointer in
 * `mr._dragPreview`, which the tokens layer draws from, and `dragend`
 * commits a single `state.updateTokenPosition` from the stored start
 * cell, so the wall check sees the whole move. A denied move redraws
 * the token where it was. A drop on a connected map asks to move the
 * party there, and the token goes back. Listener namespaces
 * (`'.tokenDrag'`) make the wiring idempotent - re-calling on the
 * same group cleanly replaces the prior bindings.
 *
 * Double-click / double-tap routes through `mr._ui.previewToken`
 * so the same read-only preview popup the entity-list uses opens for
 * map tokens too. Single-click stays as the existing select-and-drag
 * affordance.
 */

import { toast } from '../../ui/notifications.js';
import { showErrorNotification, ErrorType } from '../../utils/errorHandling.js';
import { moveSelectionBy } from '../actions/move-selection.js';
import { cellForToken } from '../token-geometry.js';
import { gridTypeOf } from '../../utils/grid-coords.js';
import { copyAt } from '../connected-maps.js';
import { copiesOnShow } from '../copies-on-show.js';
import { askToTravel } from '../actions/ask-gm.js';

const NS = '.tokenDrag';

export function enableTokenDrag(group, mr, tokenId) {
  const canMove = !!mr.state.canMoveToken?.(tokenId);

  // The tokens layer re-runs this for every visible token on every sync,
  // which is once per frame during a drag. Re-binding five listeners per
  // token per frame was pure waste, so skip when nothing changed.
  const bound = group._dragBinding;
  if (bound && bound.tokenId === tokenId && bound.canMove === canMove) return;
  group._dragBinding = { tokenId, canMove };

  group.off(`dragstart${NS} dragmove${NS} dragend${NS} dblclick${NS} dbltap${NS}`);

  // dblclick / dbltap → preview popup. Wired even when the viewer
  // can't move the token (a player viewing an NPC still gets the
  // preview), so this binding lives outside the canMove gate.
  const onDouble = () => mr._ui?.previewToken?.(tokenId);
  group.on(`dblclick${NS}`, onDouble);
  group.on(`dbltap${NS}`, onDouble);

  group.draggable(canMove);
  if (!canMove) return;

  group.on(`dragstart${NS}`, () => {
    mr.draggedToken = tokenId;
    mr.isDragging = true;
    mr._dragPreview = new Map();
    const t = mr.state.tokens.get(tokenId);
    const selection = mr.selectedTokenIds ?? new Set();
    const carried = [];
    if (selection.size > 1 && selection.has(tokenId)) {
      for (const id of selection) {
        if (id !== tokenId && mr.state.tokens.has(id)) carried.push(id);
      }
    }
    mr._dragOrigin = t ? { col: t.col, row: t.row, carried } : null;
  });

  group.on(`dragmove${NS}`, () => {
    const map = mr.state.map;
    const origin = mr._dragOrigin;
    const t = mr.state.tokens.get(tokenId);
    if (!map || !origin || !t) return;
    const cell = cellForToken(t, map, gridTypeOf(mr.state), group.x(), group.y());
    const shown = mr._dragPreview.get(tokenId) ?? origin;
    if (cell.col === shown.col && cell.row === shown.row) return;
    mr._dragPreview.set(tokenId, cell);
    previewCarried(mr, origin, cell, map);
    mr.requestDragFrame();
  });

  group.on(`dragend${NS}`, () => {
    const origin = mr._dragOrigin;
    const cell = mr._dragPreview?.get(tokenId) ?? origin;
    mr._dragOrigin = null;
    mr._dragPreview = null;
    mr.draggedToken = null;
    mr.isDragging = false;
    if (!origin) return;
    const px = mr.state.map?.cell_px;
    const copy = px && copyAt(copiesOnShow(mr), group.x() / px, group.y() / px);
    if (copy) {
      mr.render();
      askToTravel(mr, copy.pin.id);
      return;
    }
    const dCol = cell.col - origin.col;
    const dRow = cell.row - origin.row;
    if (dCol === 0 && dRow === 0) {
      mr.render();
      return;
    }
    mr.state.updateTokenPosition(tokenId, cell.col, cell.row)
      .catch((err) => reportDenied(mr, err))
      .finally(() => mr.render());
    if (origin.carried.length === 0) return;
    moveSelectionBy(mr, origin.carried, dCol, dRow).then(({ blocked }) => {
      if (blocked) toast(null, `${blocked} token${blocked === 1 ? '' : 's'} blocked by a wall`, 'info');
    });
  });
}

function previewCarried(mr, origin, cell, map) {
  const dCol = cell.col - origin.col;
  const dRow = cell.row - origin.row;
  for (const id of origin.carried) {
    const other = mr.state.tokens.get(id);
    if (!other) continue;
    const size = other.size || 1;
    mr._dragPreview.set(id, {
      col: clamp(other.col + dCol, 0, Math.max(0, map.width_cells - size)),
      row: clamp(other.row + dRow, 0, Math.max(0, map.height_cells - size)),
    });
  }
}

export function reportDenied(mr, err) {
  if (err?.type === ErrorType.WALL_BLOCKED) {
    toast(null, 'A wall is in the way.', 'info');
    return;
  }
  showErrorNotification(err);
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
