import { TOOL_GROUPS } from '../../utils/constants.js';
import { confirm } from '../confirm-dialogs.jsx';

// What the Yjs undo manager covers (src/state/YjsManager.js): this
// client's own edits to these collections, not map creation or other
// people's changes.
const COVERS = 'tokens, fog, walls, lights, pins, templates or drawings';
const UNDO_TIP = `Undo your own last change to ${COVERS} (Ctrl+Z)`;
const REDO_TIP = `Redo your own undone change to ${COVERS} (Ctrl+Y)`;

/**
 * @typedef {{ key: string, label: string, title: string, hint?: string, attrs?: object,
 *   keepOpen?: boolean, danger?: boolean, run: () => void }} MoreItem
 */

/**
 * The rows of the toolbar's More menu. Zoom rows keep the menu open so a
 * repeat zoom is one click each.
 * @returns {MoreItem[]}
 */
export function buildMoreItems(ui, group) {
  /** @type {MoreItem[]} */
  const items = [
    { key: 'undo', label: 'Undo', hint: 'Ctrl+Z', title: UNDO_TIP, attrs: { 'data-action': 'undo-drawing' }, run: () => ui.undoDrawing?.() },
    { key: 'redo', label: 'Redo', hint: 'Ctrl+Y', title: REDO_TIP, attrs: { 'data-action': 'redo-drawing' }, run: () => ui.redoDrawing?.() },
    { key: 'zoom-in', label: 'Zoom in', title: 'Zoom in', attrs: { id: 'zoom-in' }, keepOpen: true, run: () => ui.zoomIn?.() },
    { key: 'zoom-out', label: 'Zoom out', title: 'Zoom out', attrs: { id: 'zoom-out' }, keepOpen: true, run: () => ui.zoomOut?.() },
    { key: 'zoom-fit', label: 'Fit to screen', title: 'Fit the map to the screen', attrs: { id: 'zoom-fit' }, run: () => ui.mapRenderer?.fitToViewport?.() },
  ];
  if (group === TOOL_GROUPS.DRAWING) {
    items.push({
      key: 'clear-drawings', label: 'Clear all drawings', title: 'Clear all drawings', danger: true,
      attrs: { id: 'clear-drawings' },
      run: () => confirm('This deletes every drawing on the map, for everyone.',
        () => ui.clearDrawings?.(),
        { title: 'Clear drawings', confirmText: 'Clear all', confirmClass: 'dbt--danger', id: 'confirm-clear-drawings' }),
    });
  }
  return items;
}
