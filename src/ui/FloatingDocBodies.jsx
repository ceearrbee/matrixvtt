/**
 * Body views and wikilink click handler for FloatingDoc.
 */

import { h } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { handoutsSignal, pagesSignal, mapsSignal } from '../state/signals.js';
import { renderMarkdown } from '../utils/renderMarkdown.js';
import { mediaSrc } from '../utils/media-src.js';
import { renderWikilinks } from '../utils/wikilinks.js';
import { canEditPage } from '../state/reader.js';
import { PAGE_VISIBILITY } from '../utils/constants.js';
import { dispatchRollWikilink } from './tables/wikilink.js';
import { dispatchMapWikilink } from './maps/wikilink.js';
import { ensurePageThreadRoot } from '../utils/page-comments.js';
import { ThreadView } from './ThreadView.jsx';
import { describeError } from '../utils/errorHandling.js';
import { PRIVATE_HANDOUT_NOTICE, readersText, readersValue } from './handout-readers.js';
import { findableItems, findableNpcs, findablePages } from './findable.js';
import { wikilinkTargets } from './wikilink-refs.js';
import { memberDisplayName } from './member-name.js';
import { showHandoutForm, toggleHandoutVisibility, deleteHandout } from './handouts-panel.js';
import { tableLookOn } from './look.js';
import { showHandout, takeBackHandout } from './table/show-item.js';

function buildWikilinkRefs(ui) {
  const targets = wikilinkTargets(ui.state);
  const pagesByTitle = new Map();
  for (const [id, page] of findablePages(ui.state)) if (page.title) pagesByTitle.set(page.title, id);
  return { ...targets, refs: { ...targets.refs, pagesByTitle } };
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
    // A link made without a lookup (fallback) must still not open what a search hides.
    const findable = { npc: findableNpcs, item: findableItems }[kind];
    if (findable && !findable(ui.state).some(([key]) => key === id)) return;
    ({
      character: ui.showCharacterPreview,
      npc:       ui.showNPCPreview,
      item:      ui.showItemPreview,
      spell:     ui.showSpellPreview,
    }[kind])?.(id);
  }
}

/** The Table look says what the GM does with the paper, as the GM screen does: Show, Take back. */
function ReadersButton({ ui, id, handout }) {
  if (!tableLookOn()) {
    return h('button', {
      type: 'button',
      class: 'dbt dbt--sm',
      onClick: () => (ui.toggleHandoutVisibility ? ui.toggleHandoutVisibility(id) : toggleHandoutVisibility(ui, id)),
    }, handout.visible_to_players ? 'Hide from players' : 'Show to players');
  }
  const out = readersValue(handout) !== '';
  return h('button', {
    type: 'button', class: 'dbt dbt--sm', onClick: () => (out ? takeBackHandout(ui, id) : showHandout(ui, id)),
  }, out ? 'Take back' : 'Show');
}

function HandoutImage({ url }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (failedUrl === url) return h('p', { class: 'floating-doc__image-failed' }, 'This image failed to load.');
  return h('img', { class: 'floating-doc__image', src: mediaSrc(url), alt: '', onError: () => setFailedUrl(url) });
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
      h('span', { class: 'chip' }, readersText(ui, handout)),
    ]),
    handout.image_url && h(HandoutImage, { url: handout.image_url }),
    h('div', {
      class: 'markdown floating-doc__markdown',
      // eslint-disable-next-line vtt/no-raw-html-interpolation -- renderWikilinks over renderMarkdown output (wikilinks.test.js)
      dangerouslySetInnerHTML: { __html: html },
      onClick: (e) => handleWikilinkClick(ui, e),
    }),
    handout.given_to && !handout.visible_to_players && h('p', { class: 'floating-doc__private' }, [
      h('b', null, `Only you and ${isGM ? memberDisplayName(ui, handout.given_to) : 'the GM'} see this here.`),
      ` ${PRIVATE_HANDOUT_NOTICE}`,
    ]),
    isGM && h('div', { class: 'floating-doc__footer' }, [
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm',
        onClick: () => (ui.showHandoutForm ? ui.showHandoutForm(id) : showHandoutForm(ui, id)),
      }, 'Edit'),
      h(ReadersButton, { ui, id, handout }),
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
    }, h(ThreadView, { ui, rootEventId: page.thread_root_event_id, emptyText: 'No comments yet.' })),
  ]);
}
