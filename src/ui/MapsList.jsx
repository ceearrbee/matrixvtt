/**
 * MapsList - left-pane list of maps inside MapsPanel.
 */

import { h } from 'preact';
import { Card } from './Card.jsx';
import { EmptyState } from './EmptyState.jsx';
import { TrashIcon, CopyIcon } from './icons/index.jsx';
import { SaveToLibraryButton } from './library/SaveToLibraryButton.jsx';
import { LIBRARY_KIND } from '../utils/constants.js';
import { FilePickButton } from './FilePickButton.jsx';

export function MapsList({ ui, maps, selectedId, activeId, isGM, onSelect, onOpen, onPreview, onDuplicate, onDelete, onNew }) {
  return h('div', { id: 'maps-list-panel', style: 'flex:0 0 40%;border-right:0.5px solid var(--color-border);display:flex;flex-direction:column;' }, [
    h('div', { style: 'padding:var(--space-2xl);border-bottom:0.5px solid var(--color-border);' },
      h('h3', { style: 'margin:0;font-size:14px;font-weight:600;color:var(--color-text-secondary);' }, `Maps (${maps.length})`)),
    h('div', { style: 'flex:1;overflow-y:auto;padding:var(--space-xl);' },
      maps.length === 0
        ? h(EmptyState, {
            message: isGM ? 'No maps yet.' : 'No maps yet. Ask your GM to add one.',
            cta: isGM ? { label: '+ New map', onClick: onNew } : undefined,
          })
        : h('div', { id: 'maps-list', style: 'display:flex;flex-direction:column;gap:var(--space-md);' },
        maps.map(([id, cfg]) => [id, cfg, cfg.name || 'Untitled']).map(([id, cfg, name]) => h(Card, {
          key: id,
          class: `map-list-item${id === selectedId ? ' map-list-item--selected' : ''}${id === activeId ? ' map-list-item--active' : ''}`,
          ariaLabel: `Select map ${name}`,
          onActivate: () => onSelect(id),
          onDblActivate: () => onOpen(id),
          extraProps: { 'data-map-id': id },
        }, h('div', { class: 'map-list-item__header' }, [
          h('div', { class: 'map-list-item__info' }, [
            h('div', { class: 'map-list-item__name' }, name),
            h('div', { class: 'map-list-item__meta' }, `${cfg.width_cells}×${cfg.height_cells} · ${cfg.image_url ? 'image' : 'grid only'}`),
            id === activeId && h('span', { class: 'map-active-badge' }, 'Active'),
          ]),
          isGM && h('div', { style: 'display:flex;flex-direction:column;gap:var(--space-xs);' }, [
            id !== activeId && h('button', { class: 'dbt dbt--sm', title: 'Preview without showing players', onClick: (e) => { e.stopPropagation(); onPreview(id); } }, 'Preview'),
            h(SaveToLibraryButton, { ui, kind: LIBRARY_KIND.MAP, entity: { ...cfg, id }, compact: false }),
            id !== activeId && h('button', { class: 'dbt dbt--sm', 'aria-label': `Make ${name} active`, onClick: (e) => { e.stopPropagation(); onOpen(id); } }, 'Make active'),
            id !== activeId && h('button', { class: 'dbt dbt--sm', title: 'Duplicate map', 'aria-label': `Duplicate ${name}`, onClick: (e) => { e.stopPropagation(); onDuplicate(id); } }, h(CopyIcon, {})),
            id !== activeId && h('button', { class: 'dbt dbt--sm dbt--danger', title: 'Delete map', 'aria-label': `Delete ${name}`, onClick: (e) => { e.stopPropagation(); onDelete(id); } }, h(TrashIcon, {})),
          ]),
        ]))))),
    isGM && h('div', { style: 'padding:var(--space-xl);border-top:0.5px solid var(--color-border);display:flex;flex-direction:column;gap:var(--space-sm);' }, [
      h('button', { class: 'dbt btn-primary', id: 'new-map-btn', style: 'width:100%;', onClick: onNew }, '+ New map'),
      h(FilePickButton, {
        label: '⇧ Import UVTT',
        title: 'Import a Dungeondraft or Universal VTT map file',
        accept: '.dd2vtt,.uvtt,.json,application/json',
        onFile: (file) => ui.importUvttFile(file),
      }),
    ]),
  ]);
}
