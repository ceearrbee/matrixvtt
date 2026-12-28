/** Fog controls over the top of the map, while the Fog tool is open. */
import { h } from 'preact';
import { activeMapToolSignal } from '../../state/ui-signals.js';
import { pickMapTool } from '../../map/tool-groups.js';
import { FogTools } from '../toolbar/FogTools.jsx';
import { isFogTool } from '../first-use-hints.js';

export function FogStrip({ ui, phone = false, onClose }) {
  const onTool = (e) => {
    const tool = e.target.closest('[data-tool]')?.dataset.tool;
    if (tool) pickMapTool(ui, tool);
  };
  const close = () => {
    if (isFogTool(activeMapToolSignal.value)) pickMapTool(ui, 'pointer');
    onClose();
    // The strip goes away with the button that was pressed, so the map tools take the focus.
    document.querySelector(phone ? '[data-tour="things"]' : '[data-tour="map-tools"]')?.focus();
  };
  return h('div', { class: 'fog-strip table-tray', role: 'group', 'aria-label': 'Fog controls', onClick: onTool }, [
    h(FogTools, { ui, labels: true, key: 'tools' }),
    h('button', { key: 'close', type: 'button', class: 'dtb-btn fog-strip__close', 'aria-label': 'Close fog controls', title: 'Close fog controls', onClick: close }, '×'),
  ]);
}
