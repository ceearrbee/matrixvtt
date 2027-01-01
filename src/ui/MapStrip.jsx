/**
 * Canvas + drawing toolbar + zoom controls, rendered as
 * a horizontal strip inside the conversation-first chat column. The
 * <canvas> node must remain stable across re-renders so map-manager's
 * attached context/Konva stage survives.
 */

import { h } from 'preact';
import { MapCanvas } from './MapCanvas.jsx';
import { TokenActionBar } from './TokenActionBar.jsx';
import { DrawToolbar } from './DrawToolbar.jsx';
import { activeMapIdSignal, pendingPlacementSignal } from '../state/signals.js';
import { oneShotMapModeSignal } from '../state/ui-signals.js';
import { activeMapHasTokensSignal } from '../state/token-selectors.js';
import { useMapStripSize } from '../utils/map-strip-size.js';
import { isCoarsePointer } from '../utils/pointer.js';
import { MapPreviewBanner } from './MapPreviewBanner.jsx';
import { OneShotModeBanner } from './OneShotModeBanner.jsx';
import { GridCalibrationBanner } from './GridCalibrationBanner.jsx';
import { ToolHint } from './ToolHint.jsx';
import { MeasureBanner } from './MeasureBanner.jsx';
import { WallKindBanner } from './WallKindBanner.jsx';

function MapEmptyPlaceholder({ ui }) {
  const isGM = ui.state?.isGM?.() === true;
  return h('div', { class: 'map-empty', role: 'status' }, [
    h('span', { class: 'eyebrow' }, 'The campaign'),
    h('h2', { class: 'editorial-heading editorial-heading--lg' }, 'No active map'),
    h('p', { class: 'editorial-body map-empty__copy' },
      isGM
        ? 'Add a battle map, or pick one you have already made. Players see the same campaign state as soon as you switch.'
        : 'Waiting for the GM to load a map. The Journal and Scenes are usable while you wait.'),
    // Same words as the next-steps chip that asks for the same thing.
    isGM && h('button', {
      class: 'dbt btn-primary',
      onClick: () => ui.openMapsPanel?.(),
    }, 'Add a map'),
  ]);
}

// Any non-zero stored value means expanded. The almanac lays the split
// out map-dominant in CSS, so this is the marker, not a height.
const DEFAULT_STRIP_HEIGHT = 360;

/** `bare` leaves out the toolbar and the collapse control, for a shell that places its own. */
export function MapStrip({ ui, bare = false }) {
  // Subscribing here keeps the empty-state in sync with map changes
  // (GM picks a different map, room sync delivers a fresh activeMapId).
  const activeMapId = activeMapIdSignal.value;
  const hasMap = !!activeMapId && !!ui.state?.map;

  // Teaching cue for a fresh scene: a loaded map with no tokens shows
  // the GM where token placement lives instead of a blank canvas.
  const isGM = ui.state?.isGM?.() === true;
  const oneShotActive = Boolean(pendingPlacementSignal.value || oneShotMapModeSignal.value);
  const showTokenHint = hasMap && isGM && !activeMapHasTokensSignal.value && !oneShotActive;

  const userId = ui?.widgetManager?.userId ?? null;
  const roomId = ui?.widgetManager?.roomId ?? null;
  // Zero is the collapsed sentinel; any other stored value means
  // expanded. The almanac lays the split out map-dominant by design,
  // so there is no height to honour beyond that distinction.
  const [storedHeight, persistHeight] = useMapStripSize(userId, roomId);
  const collapsed = !bare && storedHeight === 0;

  const onToggleCollapse = () => persistHeight(collapsed ? DEFAULT_STRIP_HEIGHT : 0);

  return h('main', {
    id: 'main-content',
    class: `map-strip map-container map-viewport${collapsed ? ' map-strip--collapsed' : ''}`,
    role: 'main', 'aria-label': 'Game map',
  }, [
    !bare && h('button', {
      key: 'collapse',
      type: 'button',
      class: 'map-strip__collapse',
      'aria-label': collapsed ? 'Expand map strip' : 'Collapse map strip',
      'aria-expanded': String(!collapsed),
      title: collapsed ? 'Expand map strip' : 'Collapse map strip',
      onClick: onToggleCollapse,
    }, collapsed ? '▾' : '▴'),
    !hasMap ? h(MapEmptyPlaceholder, { key: 'empty', ui }) : null,
    h(MapPreviewBanner, { key: 'preview', ui }),
    h(OneShotModeBanner, { key: 'one-shot', ui }),
    h(GridCalibrationBanner, { key: 'calibration', ui }),
    h(MeasureBanner, { key: 'measure', ui }),
    isGM && h(WallKindBanner, { key: 'wall-kinds' }),
    h(ToolHint, { key: 'tool-hint', ui }),
    showTokenHint && h('div', { key: 'token-hint', class: 'map-hint', role: 'status' }, [
      h('span', null, isCoarsePointer()
        ? 'No tokens on this map yet. Long-press a square, or '
        : 'No tokens on this map yet. Right-click a square, or '),
      h('button', {
        type: 'button',
        class: 'map-hint__action',
        onClick: () => ui.beginTokenPlacement?.(),
      }, 'Place a token'),
      '.',
    ]),
    h(TokenActionBar, { key: 'token-bar', ui }),
    h(MapCanvas, { key: 'canvas', ui }),
    h('p', { key: 'desc', id: 'map-canvas-desc', class: 'sr-only' },
      'Drag tokens to move them. Scroll or pinch to zoom. Space+drag to pan. Press N or Shift+N to cycle tokens, arrow keys to move the selected token, Enter to confirm move, Escape to cancel, or M to measure distance.'),
    // Tools and zoom act on a map, so they wait for one. Without this a
    // fresh campaign's first screen stacks twelve controls - stroke
    // colour, line width, measure, zoom - on top of the placeholder
    // that is asking the GM to add the map they would act on.
    hasMap && !bare && h(DrawToolbar, { key: 'toolbar', ui }),
    h('div', { key: 'inspector', id: 'token-inspector', class: 'token-inspector', style: 'display: none;' }),
  ]);
}
