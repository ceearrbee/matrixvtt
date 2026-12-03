import { h } from 'preact';
import { EyeIcon, FogIcon } from '../icons/index.jsx';
import { fogSignal, activeMapIdSignal } from '../../state/signals.js';
import { activeMapToolSignal, fogBrushSizeSignal } from '../../state/ui-signals.js';
import { FOG_MODES, FOG_BRUSH_TOOLS } from '../../utils/ui-constants.js';
import { ToolButton } from './ToolButton.jsx';

// Brush widths in squares.
const BRUSH_SIZES = [1, 2, 3, 5];

function fogIsOn() {
  const fog = fogSignal.value.get(activeMapIdSignal.value);
  return (fog?.mode ?? FOG_MODES.HIDDEN) === FOG_MODES.HIDDEN;
}

// The accessible name is the visible label, so what a voice user reads is
// what they say; the longer tip rides in the tooltip.
function fogButton({ id, label, tip, icon, labels, ...rest }) {
  return h(ToolButton, {
    key: id, labels, label, icon, 'data-scene-action': id,
    'aria-label': label, title: tip, 'data-tooltip': tip, ...rest,
  });
}

/** Every fog action, in one place: the Scene group of the map toolbar. */
export function FogTools({ ui, labels }) {
  const tool = activeMapToolSignal.value;
  const fogOn = fogIsOn();
  const click = (run) => (e) => { e.stopPropagation(); run(); };
  return [
    h('div', { key: 'fog-sep', class: 'dtb-sep', role: 'separator' }),
    fogButton({
      id: 'toggle-fog', label: 'Fog', labels, icon: h(FogIcon, {}), 'data-tour': 'fog-toggle',
      tip: fogOn ? 'Fog is on. Click to turn it off and show the whole map' : 'Fog is off. Click to turn it on and hide the map',
      'aria-pressed': String(fogOn), active: fogOn, onClick: click(() => ui.toggleFog?.()),
    }),
    fogButton({
      id: 'reveal-fog', label: 'Reveal box', labels, icon: h(EyeIcon, {}), 'data-tour': 'fog-reveal',
      tip: 'Reveal a fog area: drag a rectangle on the map', onClick: click(() => ui.revealFogArea?.()),
    }),
    fogButton({
      id: 'hide-fog', label: 'Hide box', labels, icon: h(FogIcon, {}),
      tip: 'Hide a fog area: drag a rectangle on the map', onClick: click(() => ui.hideFogArea?.()),
    }),
    fogButton({
      id: 'brush-reveal', label: 'Reveal brush', labels, icon: h(EyeIcon, {}), 'data-tool': FOG_BRUSH_TOOLS.REVEAL,
      tip: 'Reveal fog with a brush: drag over the map', active: tool === FOG_BRUSH_TOOLS.REVEAL,
    }),
    fogButton({
      id: 'brush-hide', label: 'Hide brush', labels, icon: h(FogIcon, {}), 'data-tool': FOG_BRUSH_TOOLS.HIDE,
      tip: 'Hide fog with a brush: drag over the map', active: tool === FOG_BRUSH_TOOLS.HIDE,
    }),
    h('select', {
      key: 'brush-size', id: 'fog-brush-size', class: 'dtb-width', 'data-tour': 'fog-brush', 'aria-label': 'Brush size',
      title: 'Brush size in squares', value: String(fogBrushSizeSignal.value),
      onChange: (e) => { fogBrushSizeSignal.value = Number(e.target.value); },
    }, BRUSH_SIZES.map((n) => h('option', { key: n, value: String(n) }, n === 1 ? '1 square' : `${n} squares`))),
    fogButton({
      id: 'reveal-all-fog', label: 'Reveal all', labels, icon: h(EyeIcon, {}),
      tip: 'Reveal the whole map to players', onClick: click(() => ui.revealAllFog?.()),
    }),
    fogButton({
      id: 'hide-all-fog', label: 'Hide all', labels, icon: h(FogIcon, {}),
      tip: 'Cover the whole map with fog', onClick: click(() => ui.hideAllFog?.()),
    }),
  ];
}
