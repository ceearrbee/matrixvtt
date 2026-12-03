import { h } from 'preact';
import { FilePickButton } from '../FilePickButton.jsx';

/** The Maps window's right pane when no map is selected. */
export function EmptyPane({ ui, hasMaps, onNew }) {
  return h('div', { class: 'map-form-empty' }, [
    h('h3', null, 'Create or import a map'),
    h('p', null, hasMaps
      ? 'Or pick a map on the left to edit it.'
      : 'A map is the board your players see. Start with a blank grid, or bring one in.'),
    h('div', { class: 'row-sm' }, [
      h('button', { type: 'button', class: 'dbt btn-primary', onClick: onNew }, 'New map'),
      h(FilePickButton, {
        label: 'Import map file',
        title: 'Import a Dungeondraft or Universal VTT map file',
        accept: '.dd2vtt,.uvtt,.json,application/json',
        onFile: (file) => ui.importUvttFile(file),
      }),
    ]),
  ]);
}
