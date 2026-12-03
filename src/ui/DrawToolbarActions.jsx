import { h } from 'preact';
import { EraseIcon, PersonIcon } from './icons/index.jsx';
import { MAP_COLORS } from '../utils/ui-constants.js';
import { ToolButton } from './toolbar/ToolButton.jsx';
import { FogTools } from './toolbar/FogTools.jsx';

export function GmSceneActions({ ui, labels }) {
  const tip = 'Add a token, then click the map to place it';
  return [
    h('div', { key: 'scene-sep', class: 'dtb-sep', role: 'separator' }),
    h(ToolButton, {
      key: 'add-token', labels, label: 'Add token', icon: h(PersonIcon, {}), srName: 'Add token',
      'data-scene-action': 'add-token', 'aria-label': 'Add token', title: tip, 'data-tooltip': tip,
      onClick: (e) => { e.stopPropagation(); ui.beginTokenPlacement?.(); },
    }),
    ...FogTools({ ui, labels }),
  ];
}

export function DrawingControls({ ui, activeTool, labels }) {
  return [
    h('div', { key: 'draw-sep', class: 'dtb-sep', role: 'separator' }),
    h(ToolButton, {
      key: 'erase', labels, label: 'Erase', keyHint: 'E', active: activeTool === 'erase', icon: h(EraseIcon, {}),
      srName: 'Erase', 'data-tool': 'erase', 'aria-label': 'Erase tool (E)',
      title: 'Erase drawings (E)', 'data-tooltip': 'Erase drawings (E)',
    }),
    h('input', {
      key: 'color', type: 'color', id: 'draw-color', value: MAP_COLORS.DRAW_DEFAULT,
      title: 'Stroke colour', 'aria-label': 'Stroke colour', class: 'dtb-color',
      onChange: (e) => ui.setDrawColor?.(e.target.value),
    }),
    h('select', {
      key: 'width', id: 'draw-width', title: 'Line width', 'aria-label': 'Line width', class: 'dtb-width',
      onChange: (e) => ui.setDrawWidth?.(e.target.value),
    }, [
      h('option', { value: '2' }, 'Thin'),
      h('option', { value: '3', selected: true }, 'Normal'),
      h('option', { value: '6' }, 'Thick'),
    ]),
  ];
}
