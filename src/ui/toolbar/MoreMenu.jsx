import { h } from 'preact';
import { ToolMenu } from './ToolMenu.jsx';
import { buildMoreItems } from './more-menu-items.js';

const TIP = 'More: undo, redo and zoom';

/** The toolbar's overflow: Undo, Redo, zoom and (Draw group) Clear all. */
export function MoreMenu({ ui, group, labels }) {
  return h(ToolMenu, {
    menuId: 'map-more-menu', menuLabel: 'More map actions', items: buildMoreItems(ui, group),
    button: {
      labels, label: 'More', icon: '⋯', 'data-map-more': true, 'aria-label': 'More map actions', title: TIP, 'data-tooltip': TIP,
    },
  });
}
