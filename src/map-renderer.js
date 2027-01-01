/**
 * MapRenderer - Konva-based canvas orchestrator.
 *
 * Owns the Konva Stage and Layers, and bridges StateManager signals
 * to imperative Konva mutations. Handles high-frequency rendering
 * (tokens, drawings) with frame-based batching.
 */

import Konva from 'konva';
import { EVENT_TYPES, ENTITY_TYPES, VTT_EVENTS } from './utils/constants.js';
import { logger } from './utils/logger.js';
import { readThemeColors } from './map/theme-colors.js';
import {
  tokensSignal, fogSignal, activeMapIdSignal, drawingsSignal,
  wallsSignal, templatesSignal, pinsSignal, pathsSignal, mapsSignal,
} from './state/signals.js';
import { effect } from '@preact/signals';
import { createStage, destroyStage, resizeStage, syncStageTransform, fitToViewport } from './map/stage.js';
import { setupLayers } from './map/setup-layers.js';
import { setupTools, buildStroke } from './map/input/tools.js';
import { cancelBrushStroke } from './map/actions/fog-brush.js';
import { strokeCancel } from './map/input/strokes.js';
import { forgetFirstTap } from './map/input/two-taps.js';
import { tokenCentre } from './map/token-geometry.js';
import { gridTypeOf } from './utils/grid-coords.js';
import { playActionFloat } from './map/actions/action-float.js';
import { setupPanZoom, zoomAround, ZOOM_STEP } from './map/input/pan-zoom.js';
import { setupKeyboard } from './map/input/keyboard.js';
import { drawsDoorsSignal, selectedTokenIdsSignal, oneShotMapModeSignal, viewAsPlayerSignal } from './state/ui-signals.js';
import {
  selectOne, selectMany, toggleInSelection, primaryOf,
} from './map/token-selection.js';
import { attachMapActions } from './map/map-actions-wiring.js';
import { panToToken } from './map/layers/tokens.js';
import { frameView } from './map/frame-token.js';
import { centreOn, fadeIn, glideTo, placeBesideMap, slideFrom } from './map/view-slide.js';
import { copiesOnShow } from './map/copies-on-show.js';
import { getActiveCombatantRingAlpha } from './map/layers/token-group.js';
import { prefersReducedMotion } from './utils/reduced-motion.js';
import { FrameBatcher } from './state/YjsSignalBridge.js';
import { DEFAULT_PING_COLOR, MAP_COLORS } from './utils/ui-constants.js';
import { clearRemoteMeasures } from './map/shared-measure.js';
import { clearMeasure } from './map/input/measure.js';
import { sendEphemeralEvent } from './utils/ephemeral-events.js';
import { syncActiveMapTool } from './map/tool-groups.js';

const TURN_PULSE_FRAME_MS = 50;

export class MapRenderer {
  /**
   * @param {HTMLElement} host
   * @param {import('./state/StateManager').StateManager} state
   */
  constructor(host, state) {
    this.host = host;
    this.canvas = host;
    this.state = state;

    /** @type {import('konva').default.Stage | null} */
    this.stage = null;
    // The map window inside the stage. Set by resizeStage().
    this.view = { x: 0, y: 0, width: 800, height: 600 };
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.activeTool = 'pointer';
    this.drawColor = MAP_COLORS.DRAW_DEFAULT;
    this.drawWidth = 3;
    this.selectedToken = null;

    this.areaSelectionMode = null;
    this.areaSelectionStart = null;
    this.areaSelectionCurrent = null;
    // The fog brush stroke in progress, painted by the overlays layer.
    this._fogBrush = null;

    this._touchDragPreview = null;
    this._layerSyncers = [];
    // Subset of _layerSyncers whose output depends on token position, used
    // for drag frames. Populated by setupLayers().
    this._dragLayerSyncers = [];
    this._layerDisposers = [];

    // Image cache for getOrLoadImage(); reads `mr._tokenImages.has(url)`
    // so it must exist before any layer with an image_url syncs.
    /** @type {Map<string, HTMLImageElement>} */
    this._tokenImages = new Map();

    // Auto-fit bookkeeping. `_lastFitted*` make the fit effect
    // re-run only when the active map or the maps beside it change (not on
    // every token move). `_userFramedViewport` flips true after any user pan / zoom
    // so resize() preserves their framing instead of clobbering it.
    this._lastFittedMapId = null;
    this._lastFittedCopies = '';
    this._userFramedViewport = false;
    /** @type {string | null} */
    this._framedToken = null;

    // Populated by setupLayers() - declared here so JSDoc / tsc see
    // them as instance fields rather than dynamic any.
    /** @type {import('konva').default.Layer | null} */
    this._tokensLayer = null;
    /** @type {any} */
    this._turnRing = null;
    this._lastPulseAt = -Infinity;
    /** @type {(() => void) | null} */
    this._disposeTokensLayer = null;
    /** @type {{ addPing: (x: number, y: number, color?: string) => void } | null} */
    this._pingsApi = null;
    this._remoteMeasures = new Map();
    /** @type {{ addBubble: (x: number, y: number, body: string) => void, layer: any, destroy: () => void } | null} */
    this._speechBubblesApi = null;
    /** @type {{ addFloat: (x: number, y: number, text: string, colorKey: string) => void, layer: any, destroy: () => void } | null} */
    this._actionFloatsApi = null;
    /** @type {(() => void) | null} */
    this._syncTokensLayer = null;

    this._colors = readThemeColors(this.host);
    attachMapActions(this);
    createStage(this);
    setupLayers(this);
    this.resize();
    this._disposeTools = setupTools(this);
    this._disposePanZoom = setupPanZoom(this);
    this._disposeKeyboard = setupKeyboard(this);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._renderBatcher = new FrameBatcher(() => this.render());
    this._dragBatcher = new FrameBatcher(() => this.renderDragFrame());
    this._panBatcher = new FrameBatcher(() => this.renderPanFrame());

    let primed = false;
    this._disposeEffect = effect(() => {
      drawingsSignal.value;
      fogSignal.value; activeMapIdSignal.value;
      wallsSignal.value; templatesSignal.value;
      pinsSignal.value; pathsSignal.value; mapsSignal.value;
      viewAsPlayerSignal.value;

      if (primed) this.requestRender();
      else primed = true;
    });

    let tokensPrimed = false;
    this._disposeTokensEffect = effect(() => {
      tokensSignal.value;
      if (tokensPrimed) this.requestDragFrame();
      else tokensPrimed = true;
    });

    this._onThemeChange = () => { this._colors = readThemeColors(this.host); this.render(); };
    window.addEventListener(VTT_EVENTS.THEME_CHANGE, this._onThemeChange);
    this._systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    this._systemTheme.addEventListener('change', this._onThemeChange);

    this._disposeFitEffect = effect(() => {
      const id = activeMapIdSignal.value;
      const maps = mapsSignal.value;
      if (!id || !maps.get(id)) return;
      const copies = copiesOnShow(this).map((c) => `${c.mapId}@${c.x},${c.y}`).join();
      const isNewMap = id !== this._lastFittedMapId;
      if (!isNewMap && copies === this._lastFittedCopies) return;
      const lastMapId = this._lastFittedMapId;
      const beside = isNewMap && lastMapId ? placeBesideMap(this, lastMapId) : null;
      this._lastFittedMapId = id;
      this._lastFittedCopies = copies;
      if (isNewMap) this._userFramedViewport = false;
      if (!this._userFramedViewport) frameView(this);
      if (beside) slideFrom(this, beside);
      else if (isNewMap && lastMapId) fadeIn(this);
    });

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(host);
    }
  }

  requestRender() {
    this._renderBatcher.request();
  }

  /** A pan moves the stage, not its contents, so no layer needs a re-sync. */
  requestPanFrame() {
    this._panBatcher.request();
  }

  renderPanFrame() {
    syncStageTransform(this);
    this.stage?.batchDraw();
  }

  destroy() {
    window.removeEventListener(VTT_EVENTS.THEME_CHANGE, this._onThemeChange);
    this._systemTheme.removeEventListener('change', this._onThemeChange);
    window.removeEventListener('resize', this._onResize);
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._disposeFitEffect?.();
    this._disposeEffect?.();
    this._disposeTokensEffect?.();
    this._disposeTools?.();
    this._disposePanZoom?.();
    this._disposeKeyboard?.();
    this._disposeTokensLayer?.();
    for (const d of this._layerDisposers) d();
    this._layerDisposers = [];
    this.cancelCombatFrame();
    this._renderBatcher.cancel();
    this._dragBatcher.cancel();
    this._panBatcher.cancel();
    this._tokenImages?.clear();
    clearRemoteMeasures(this);
    destroyStage(this);
  }

  /** Manually re-frame the active map (resets the user-framed flag). */
  fitToViewport() {
    this._framedToken = null;
    this._userFramedViewport = false;
    fitToViewport(this);
  }

  /** Go close to a token until the user moves the map, or back to the whole map with null. */
  frameToken(tokenId) {
    if (!tokenId && !this._framedToken) return;
    this._framedToken = tokenId;
    this._userFramedViewport = false;
    frameView(this);
  }

  resize() {
    resizeStage(this);
    if (!this._userFramedViewport) frameView(this);
    this.render();
  }

  render() {
    syncStageTransform(this);
    this._syncTokensLayer?.();
    for (const s of this._layerSyncers) s();
  }

  /**
   * Coalesce drag-driven repaints to one per animation frame. Pointer
   * events fire faster than frames on high-polling-rate mice, so a
   * per-event sync did redundant work the compositor never showed.
   */
  requestDragFrame() {
    this._dragBatcher.request();
  }

  /**
   * Repaint only what a moving token can change: the token groups
   * themselves plus the layers that read token positions (lights,
   * transient overlays, fog vision cones). Walls, grid, map background,
   * drawings, templates and pins are untouched by a drag, so re-syncing
   * them per frame was the dominant cost of dragging on a busy map.
   */
  renderDragFrame() {
    syncStageTransform(this);
    this._syncTokensLayer?.();
    for (const s of this._dragLayerSyncers) s();
  }

  // Bridge for local drawing preview (src/map/layers/drawings.js)
  _buildStroke(start, end, pencilPoints) {
    return buildStroke(this, start, end, pencilPoints);
  }

  setTool(name) {
    if (name !== this.activeTool) {
      if (this._fogBrush) cancelBrushStroke(this);
      strokeCancel();
      forgetFirstTap();
      clearMeasure(this);
    }
    if (name !== 'wall') drawsDoorsSignal.value = false;
    this.activeTool = name;
    this._connectFrom = null;
    syncActiveMapTool(name);
    this.render();
  }

  /**
   * Selects a single token and synchronizes primary selection signals.
   */
  setSelectedToken(id) {
    this._applySelection(selectOne(this.selectedTokenIds, id));
  }

  /**
   * Extend or shrink the selection, keeping the primary in step so the
   * sheet panels follow the last token the user touched.
   */
  toggleSelectedToken(id) {
    this._applySelection(toggleInSelection(this.selectedTokenIds, id));
  }

  setSelectedTokens(ids) {
    this._applySelection(selectMany(this.selectedTokenIds, ids));
  }

  get selectedTokenIds() {
    return selectedTokenIdsSignal.value;
  }

  _applySelection(next) {
    selectedTokenIdsSignal.value = next;
    this._setPrimarySelection(primaryOf(next));
  }

  _setPrimarySelection(id) {
    this.selectedToken = id;
    if (this.state) {
      this.state.selectedToken = id;
      const token = id ? this.state.tokens?.get?.(id) : null;
      if (token?.sheet_id) {
        if (token.type === ENTITY_TYPES.NPC) {
          this.state.selectedNPCId = token.sheet_id;
        } else {
          this.state.selectedCharacterId = token.sheet_id;
        }
      } else if (!id) {
        // Explicit clear: drop both selection ids so neither sheet
        // sticks on the previously-selected entity.
        this.state.selectedCharacterId = null;
        this.state.selectedNPCId = null;
      }
    }
    this.render();
  }

  panToToken(tokenId, options) { panToToken(this, tokenId, options); }

  panTo(x, y) {
    centreOn(this, x, y);
    this.render();
  }

  glideTo(x, y) { glideTo(this, x, y); }

  zoomIn()  { this._zoomAroundCentre(ZOOM_STEP); }
  zoomOut() { this._zoomAroundCentre(1 / ZOOM_STEP); }

  _zoomAroundCentre(factor) {
    if (!this.stage) return;
    zoomAround(this, this.view.width / 2, this.view.height / 2, factor);
  }

  /**
   * Pulse the active combatant's turn ring by changing its opacity and
   * redrawing only the overlay layer that holds it. The tokens layer sync
   * places and shows the ring.
   */
  scheduleCombatFrame() {
    const layer = this._turnRing?.getLayer();
    if (this._combatAnim || !layer || prefersReducedMotion()) return;
    this._lastPulseAt = -Infinity;
    this._combatAnim = new Konva.Animation(
      (frame) => this.pulseTurnRing(frame?.time ?? performance.now()),
      layer,
    );
    this._combatAnim.start();
  }

  /** Returns false to tell Konva the frame needs no redraw. */
  pulseTurnRing(time) {
    const ring = this._turnRing;
    if (!ring?.visible()) return false;
    if (time - this._lastPulseAt < TURN_PULSE_FRAME_MS) return false;
    this._lastPulseAt = time;
    ring.opacity(getActiveCombatantRingAlpha(time));
    return true;
  }

  cancelCombatFrame() {
    if (this._combatAnim) { this._combatAnim.stop(); this._combatAnim = null; }
  }

  cancelAreaSelection() {
    this.areaSelectionMode = this.areaSelectionStart = this.areaSelectionCurrent = null;
    if (oneShotMapModeSignal.value?.kind === 'area') oneShotMapModeSignal.value = null;
    this.render();
  }

  addPing(x, y, color) { this._pingsApi?.addPing(x, y, color || DEFAULT_PING_COLOR); }

  /**
   * Show a transient chat-bubble above a token, ~3.5s with a quick
   * fade. Called from chat-send's local echo and the sync-echo
   * _onChat handler. No-op if the token can't be located on the
   * current map (e.g. token belongs to a different map, or its
   * grid coordinates are missing).
   */
  showSpeechBubble(tokenId, body) {
    if (!this._speechBubblesApi) return;
    const centre = tokenCentre(this.state.map, this.state.tokens?.get?.(tokenId), gridTypeOf(this.state));
    if (centre) this._speechBubblesApi.addBubble(centre.x, centre.y, body);
  }

  /** Float a live combat result ("-8", "+5", "miss") over its target token. */
  showActionFloat(action) {
    playActionFloat(this, action);
  }

  broadcastPing(x, y, color, { focus = false } = {}) {
    const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_PING_COLOR;
    this.addPing(x, y, safeColor);
    const map = this.state.map;
    if (!map || !this.state.sendRoomEvent) return;
    const x_frac = Math.round((x / (map.width_cells * map.cell_px)) * 10000);
    const y_frac = Math.round((y / (map.height_cells * map.cell_px)) * 10000);
    sendEphemeralEvent(this.state, EVENT_TYPES.PING, {
      map_id: map.id, x_frac, y_frac, color: safeColor, ts: Date.now(), ...(focus && { focus }),
    }).catch((err) => logger.warn('MapRenderer', 'broadcastPing send failed', err));
  }
}
