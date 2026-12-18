/** The map's tools on a phone, behind one button. A larger screen has the edge folder. */
import { h, Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { activeMapToolSignal } from '../../state/ui-signals.js';
import { DrawToolbar } from '../DrawToolbar.jsx';
import { EditIcon } from '../icons/index.jsx';
import { MapSetup } from './MapSetup.jsx';

export function ToolRail({ ui, isGM, fogOpen, onFogOpen }) {
  const [open, setOpen] = useState(false);
  const tool = activeMapToolSignal.value;
  useEffect(() => { setOpen(false); }, [tool, fogOpen]);

  // Unmounting the toolbar would drop the tool in hand, so a closed rail is only hidden.
  return h(Fragment, null, [
    h('div', { class: 'phone-tools', key: 'buttons' }, [
      h('button', {
        key: 'tools', type: 'button', class: 'table-plastic', 'data-tour': 'phone-tools', 'aria-label': 'Map tools', title: 'Map tools',
        'aria-expanded': String(open), onClick: () => setOpen((v) => !v),
      }, h(EditIcon, {})),
      h('button', {
        key: 'fit', type: 'button', class: 'table-plastic', 'aria-label': 'Show the whole map', title: 'Show the whole map',
        onClick: () => ui.mapRenderer?.fitToViewport(),
      }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' }))),
    ]),
    h('div', { class: 'table-rail table-plastic', key: 'rail', 'data-open': String(open) }, [
      h(DrawToolbar, { ui, setup: false, key: 'tools' }),
      isGM && h(MapSetup, { ui, fogOpen, onFogOpen, key: 'setup' }),
    ]),
  ]);
}
