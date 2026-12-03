/**
 * Body views and wikilink click handler for FloatingDoc.
 */

import { h } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { handoutsSignal, pagesSignal, mapsSignal } from '../state/signals.js';
import { renderMarkdown } from '../utils/renderMarkdown.js';
import { renderWikilinks } from '../utils/wikilinks.js';
import { canEditPage } from '../state/reader.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { dispatchRollWikilink } from './tables/wikilink.js';
import { dispatchMapWikilink } from './maps/wikilink.js';
import { ensurePageThreadRoot } from '../utils/page-comments.js';
import { ThreadView } from './ThreadView.jsx';
import { describeError } from '../utils/errorHandling.js';
import { showHandoutForm, toggleHandoutVisibility, deleteHandout } from './handouts-panel.js';

function buildWikilinkRefs(ui) {
  const titleToId = new Map();
  for (const [id, ho] of ui.state.handouts.entries()) if (ho?.title) titleToId.set(ho.title, id);
  const pagesByTitle = new Map();
  for (const p of ui.state.pages.values()) if (p?.title) pagesByTitle.set(p.title, p.id);
  return {
    titleToId,
    tables: ui.state.tables,
    refs: {
      pagesByTitle,
      characters: ui.state.characters,
      npcs: ui.state.npcs,
      items: ui.state.items,
      spells: ui.state.spells,
      maps: ui.state.maps,
    },
  };
}

export function handleWikilinkClick(ui, e) {
  const handoutLink = e.target.closest?.('a.wikilink[data-handout-id]');
  if (handoutLink) {
    e.preventDefault();
    ui.openDoc('handout', handoutLink.getAttribute('data-handout-id'));
    return;
  }
  const pageLink = e.target.closest?.('a.wikilink[data-page-id]');
  if (pageLink) {
    e.preventDefault();
    ui.openDoc('page', pageLink.getAttribute('data-page-id'));
    return;
  }
  const rollLink = e.target.closest?.('a.wikilink[data-roll-table]');
  if (rollLink) {
    e.preventDefault();
    e.stopPropagation();
    dispatchRollWikilink(ui, rollLink);
    return;
  }
  const mapLink = e.target.closest?.('a.wikilink[data-map-id]');
  if (mapLink) {
    e.preventDefault();
    e.stopPropagation();
    dispatchMapWikilink(ui, mapLink);
    return;
  }
  const previewLink = e.target.closest?.('a.wikilink[data-preview-kind]');
  if (previewLink) {
    e.preventDefault();
    const kind = previewLink.getAttribute('data-preview-kind');
    const id = previewLink.getAttribute('data-preview-id');
    ({
      character: ui.showCharacterPreview,
      npc:       ui.showNPCPreview,
      item:      ui.showItemPreview,
      spell:     ui.showSpellPreview,
    }[kind])?.(id);
  }
}

export function HandoutBody({ ui, handout, handoutId }) {
  handoutsSignal.value; // subscribe so cross-handout wikilinks re-resolve
  const id = handoutId ?? handout.id;
  const isGM = !!ui.state?.isGM?.();
  const wl = useMemo(() => buildWikilinkRefs(ui), [handoutsSignal.value, pagesSignal.value, mapsSignal.value]);
  const html = useMemo(
    () => renderWikilinks(renderMarkdown(handout.content || ''), wl.titleToId, wl.tables, wl.refs),
    [handout.content, wl],
  );
  return h('div', { class: 'floating-doc__body' }, [
    isGM && h('div', { class: 'floating-doc__chips' }, [
      h('span', { class: 'chip' }, handout.visible_to_players ? 'Visible to players' : 'Hidden from players'),
    ]),
    handout.image_url && h('img', {
      class: 'floating-doc__image',
      src: handout.image_url,
      alt: '',
    }),
    h('div', {
      class: 'markdown floating-doc__markdown',
      // eslint-disable-next-line vtt/no-raw-html-interpolation -- renderWikilinks over renderMarkdown output (wikilinks.test.js)
      dangerouslySetInnerHTML: { __html: html },
      onClick: (e) => handleWikilinkClick(ui, e),
    }),
    isGM && h('div', { class: 'floating-doc__footer' }, [
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: () => (ui.showHandoutForm ? ui.showHandoutForm(id) : showHandoutForm(ui, id)),
      }, 'Edit'),
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: () => (ui.toggleHandoutVisibility ? ui.toggleHandoutVisibility(id) : toggleHandoutVisibility(ui, id)),
      }, handout.visible_to_players ? 'Hide from players' : 'Show to players'),
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm dbt--danger',
        onClick: () => (ui.deleteHandout ? ui.deleteHandout(id) : deleteHandout(ui, id)),
      }, 'Delete'),
    ]),
  ]);
}

export function PageBody({ ui, page, pageId }) {
  handoutsSignal.value; pagesSignal.value; mapsSignal.value;
  const id = pageId ?? page.id;
  const [commentsOpen, setCommentsOpen] = useState(false);
  const wl = useMemo(() => buildWikilinkRefs(ui), [handoutsSignal.value, pagesSignal.value, mapsSignal.value]);
  const html = useMemo(
    () => renderWikilinks(renderMarkdown(page.body || ''), wl.titleToId, wl.tables, wl.refs),
    [page.body, wl],
  );
  const mayEdit = canEditPage(ui.state, page);
  const canToggleVis = mayEdit && page.visibility !== PAGE_VISIBILITY.PRIVATE;

  return h('div', { class: 'floating-doc__body' }, [
    h('div', { class: 'floating-doc__chips' }, [
      h('span', { class: 'chip' }, page.kind),
      h('span', { class: 'chip' }, page.visibility),
      h('span', { class: 'chip' }, `Edited ${new Date(page.updated_at).toLocaleDateString()}`),
    ]),
    h('div', {
      class: 'markdown floating-doc__markdown',
      // eslint-disable-next-line vtt/no-raw-html-interpolation -- renderWikilinks over renderMarkdown output (wikilinks-pages.test.js)
      dangerouslySetInnerHTML: { __html: html },
      onClick: (e) => handleWikilinkClick(ui, e),
    }),
    h('div', { class: 'floating-doc__footer' }, [
      mayEdit && h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: () => ui.showPageForm?.(id),
      }, 'Edit'),
      canToggleVis && h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: () => ui.togglePageVisibility?.(id),
      }, page.visibility === PAGE_VISIBILITY.PLAYERS ? 'Hide from players' : 'Show to players'),
      mayEdit && h('button', {
        type: 'button',
        class: 'dbt dbt--sm dbt--danger',
        onClick: () => ui.deletePage?.(id),
      }, 'Delete'),
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: async () => {
          if (!commentsOpen) {
            try { await ensurePageThreadRoot(ui.state, id); }
            catch (err) { ui._toast?.(describeError('Could not load comments', err), 'error'); return; }
          }
          setCommentsOpen((v) => !v);
        },
      }, commentsOpen ? 'Hide comments' : 'Show comments'),
    ]),
    commentsOpen && page.thread_root_event_id && h('div', {
      class: 'floating-doc__comments',
    }, h(ThreadView, { ui, rootEventId: page.thread_root_event_id })),
  ]);
}
