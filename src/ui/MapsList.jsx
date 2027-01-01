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
import { MapThumb, thumbSource } from './maps/MapThumb.jsx';
import { tableLookOn } from './look.js';

const PICTURE_WORDS = { image: 'image', tile: 'texture', generated: 'generated', grid: 'grid only' };

export function MapsList({ ui, maps, selectedId, activeId, isGM, onSelect, onOpen, onPreview, onDuplicate, onDelete, onNew, onConnect }) {
  // The Table look names these as the GM screen does: Look, Put down.
  const table = tableLookOn();
  return h('div', { id: 'maps-list-panel', class: 'maps-window__list' }, [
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
        }, [
          h('div', { class: 'map-list-item__header' }, [
            isGM && h(MapThumb, { map: cfg }),
            h('div', { class: 'map-list-item__info' }, [
              h('div', { class: 'map-list-item__name' }, name),
              h('div', { class: 'map-list-item__meta' }, `${cfg.width_cells}×${cfg.height_cells} · ${PICTURE_WORDS[thumbSource(cfg).kind]}`),
              id === activeId && h('span', { class: 'map-active-badge' }, 'Active'),
            ]),
          ]),
          isGM && h('div', { class: 'map-list-item__actions' }, [
            id !== activeId && h('button', {
              class: 'dbt dbt--sm', title: table ? 'Look without showing players' : 'Preview without showing players',
              'aria-label': table ? `Look at ${name}` : undefined, onClick: (e) => { e.stopPropagation(); onPreview(id); },
            }, table ? 'Look' : 'Preview'),
            h(SaveToLibraryButton, { ui, kind: LIBRARY_KIND.MAP, entity: { ...cfg, id }, compact: false }),
            id !== activeId && h('button', {
              class: 'dbt dbt--sm', 'aria-label': table ? `Put down ${name}` : `Make ${name} active`, onClick: (e) => { e.stopPropagation(); onOpen(id); },
            }, table ? 'Put down' : 'Make active'),
            id !== activeId && h('button', { class: 'dbt dbt--sm', title: 'Duplicate map', 'aria-label': `Duplicate ${name}`, onClick: (e) => { e.stopPropagation(); onDuplicate(id); } }, h(CopyIcon, {})),
            id !== activeId && h('button', { class: 'dbt dbt--sm dbt--danger', title: 'Delete map', 'aria-label': `Delete ${name}`, onClick: (e) => { e.stopPropagation(); onDelete(id); } }, h(TrashIcon, {})),
          ]),
        ])))),
    isGM && h('div', { style: 'padding:var(--space-xl);border-top:0.5px solid var(--color-border);display:flex;flex-direction:column;gap:var(--space-sm);' }, [
      h('button', { class: 'dbt btn-primary', id: 'new-map-btn', style: 'width:100%;', onClick: onNew }, '+ New map'),
      onConnect && h('button', { class: 'dbt', style: 'width:100%;', onClick: onConnect }, 'Connect a map'),
      h(FilePickButton, {
        label: '⇧ Import UVTT',
        title: 'Import a Dungeondraft or Universal VTT map file',
        accept: '.dd2vtt,.uvtt,.json,application/json',
        onFile: (file) => ui.importUvttFile(file),
      }),
    ]),
  ]);
}
