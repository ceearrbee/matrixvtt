/**
 * Konva token layer.
 *
 * Holds one
 * `Konva.Group` per token and keeps it in sync with `tokensSignal`
 * via an `effect()`. Rendering only - input travels through the
 * map input handlers.
 *
 * Each Group's contents mirror the legacy Canvas2D output:
 *   · selection ring + active-combatant pulse
 *   · body (circle filled with colour, or circular image)
 *   · ruleset `token.overlays[]` (resource bars / pips / badges) via a
 *     custom Konva.Shape that delegates to the existing Canvas2D drawer
 *     so we keep the single source of truth for that logic
 *   · legacy HP bar fallback when no ruleset overlays are declared
 *   · facing arrow
 *   · name label
 *   · condition ring
 */

import { effect } from '@preact/signals';
import Konva from 'konva';
import { tokensSignal, activeMapIdSignal, pinsSignal } from '../../state/signals.js';
import { visibleTokensForViewer } from '../../utils/tokenLayer.js';
import { labelSignature } from '../label-signature.js';
import { enableTokenDrag } from '../input/token-drag.js';
import { createRevealedSetCache } from '../fog-cells.js';
import { buildGroup, updateGroup, partsOf } from './token-group.js';
import { shownAt } from './token-disc.js';
import { syncTokenBadge, pruneTokenBadges } from './hidden-badge.js';
import { placeAllLabels } from './token-labels.js';
import { drawsGmView } from '../view-as-player.js';
import { currentTurnTokenId } from '../../state/reader.js';

/** Centres the map on a token. With `onlyIfHidden` it leaves a map alone that already shows it. */
export function panToToken(mr, tokenId, { onlyIfHidden = false } = {}) {
  const t = mr.state?.tokens?.get?.(tokenId);
  if (!t) return;
  const px = Number.isFinite(mr.state?.map?.cell_px) && mr.state.map.cell_px > 0 ? mr.state.map.cell_px : 40;
  const col = Number.isFinite(t.col) ? t.col : 0;
  const row = Number.isFinite(t.row) ? t.row : 0;
  const rawTx = t.x !== undefined ? t.x : (col + 0.5) * px;
  const rawTy = t.y !== undefined ? t.y : (row + 0.5) * px;
  const tx = Number.isFinite(rawTx) ? rawTx : 0;
  const ty = Number.isFinite(rawTy) ? rawTy : 0;
  const zoom = Number.isFinite(mr.zoom) && mr.zoom > 0 ? mr.zoom : 1;
  const canvasW = mr.view?.width ?? mr.canvas?.clientWidth ?? mr.canvas?.width ?? 800;
  const canvasH = mr.view?.height ?? mr.canvas?.clientHeight ?? mr.canvas?.height ?? 600;
  const x = (mr.panX ?? 0) + tx * zoom;
  const y = (mr.panY ?? 0) + ty * zoom;
  if (onlyIfHidden && x >= 0 && x <= canvasW && y >= 0 && y <= canvasH) return;
  mr.panX = canvasW / 2 - tx * zoom;
  mr.panY = canvasH / 2 - ty * zoom;
  mr.render();
}

export function createTokensLayer(stage, mr) {
  const layer = new Konva.Layer();
  stage.add(layer);

  const groups = new Map();
  const badges = new Map();
  // Cache the last (id, x, y, size, name) signature so the O(N²)
  // collision pass skips when nothing affecting label placement has
  // changed. HP-only updates, condition toggles, drag-in-progress
  // (which sets the same x/y after settling) re-render the token
  // group but don't move the label.
  let _lastLabelSig = '';
  // sync() runs on every render, including each dragmove frame, so the
  // revealed-cell Set is cached by array identity instead of rebuilt.
  const getRevealedSet = createRevealedSetCache();

  function keepId(id, token, viewer, fogRevealed) {
    if (viewer.isGM) return true;
    if (token.visible === false) return false;
    // Call as a method so `this` binds to mr.state - the StateManager
    // method forwards to reader.isTokenVisibleToPlayer(this, token, ...)
    // and an unbound call hits a `sm is undefined` crash inside isGM.
    const sm = mr.state;
    if (typeof sm?.isTokenVisibleToPlayer === 'function'
      && !sm.isTokenVisibleToPlayer(token, fogRevealed)) return false;
    return true;
  }

  function placeBadge(id, group, show) {
    syncTokenBadge(layer, badges, id, {
      show,
      ...shownAt(group),
      radius: partsOf.get(group).body.radius(),
      zoom: Number.isFinite(mr.zoom) && mr.zoom > 0 ? mr.zoom : 1,
    });
  }

  /** The badge and the turn ring are drawn beside the group, so they are moved along with it. */
  function followGlide(id) {
    const group = groups.get(id);
    if (badges.get(id)?.visible()) placeBadge(id, group, true);
    if (mr._turnRing && currentTurnTokenId(mr.state?.initiative) === id) {
      mr._turnRing.position(shownAt(group));
      mr._turnRing.getLayer()?.batchDraw();
    }
  }

  function sync() {
    const tokens = tokensSignal.value;
    const activeId = activeMapIdSignal.value;
    const isGM = drawsGmView(mr);
    const viewer = { isGM };
    const fogRevealed = getRevealedSet(mr.state?.fog?.revealed);
    const visible = visibleTokensForViewer(tokens, viewer);
    const keep = new Set();
    mr._turnRing?.visible(false);

    for (const token of visible) {
      const id = token.id;
      if (token.map_id !== activeId) continue;
      if (!keepId(id, token, viewer, fogRevealed)) continue;
      keep.add(id);
      let group = groups.get(id);
      if (!group) {
        group = buildGroup();
        groups.set(id, group);
        group.on('glide', () => followGlide(id));
        layer.add(group);
      }
      updateGroup(group, token, id, mr);
      placeBadge(id, group, isGM && token.visible === false);
      enableTokenDrag(group, mr, id);
    }
    pruneTokenBadges(badges, keep);
    for (const [id, group] of groups) {
      if (!keep.has(id)) {
        group.destroy();
        groups.delete(id);
      }
    }
    // Second pass: place name labels above their markers, stacking upward
    // when they would overlap. Pin labels share the same pass.
    const pinGroups = mr._pinsLayer?.groups;
    const sig = `${labelSignature(visible.filter((t) => keep.has(t.id)), pinsSignal.value, mr.zoom, activeId)}|${mr.selectedToken}`;
    if (sig !== _lastLabelSig) {
      _lastLabelSig = sig;
      placeAllLabels(groups, pinGroups, mr);
    }
    layer.batchDraw();
    mr._turnRing?.getLayer()?.batchDraw();
  }

  const dispose = effect(() => {
    // read the signals so the effect subscribes - pins included so a pin
    // add/move/relabel re-runs the combined label placement.
    tokensSignal.value;
    activeMapIdSignal.value;
    pinsSignal.value;
    sync();
  });

  return { layer, groups, badges, dispose, sync };
}
