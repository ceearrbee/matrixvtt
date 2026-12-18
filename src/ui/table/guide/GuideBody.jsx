/** What the guide shows: chapter names first, then one chapter, with one topic open at a time. */
import { h } from 'preact';
import { useMemo } from 'preact/hooks';
import { chaptersFor, searchTopics } from './guide-topics.js';

const inDocument = (id) => document.querySelector(`[data-tour="${id}"]`) !== null;

function Topic({ topic, open, phone, onToggle, onShow }) {
  const { id, title, text, show, waits } = topic;
  const ready = show && inDocument((phone && show.phoneAnchor) || show.anchor);
  return h('li', { class: 'guide-topic' }, [
    h('button', {
      type: 'button', class: 'guide-topic__title', 'aria-expanded': String(open), 'aria-controls': `guide-${id}`, onClick: onToggle,
    }, title),
    h('div', { id: `guide-${id}`, class: 'guide-topic__body', hidden: !open }, open && [
      h('p', null, text.join(' ')),
      ready && h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => onShow(topic) }, 'Show me'),
      !ready && waits && h('p', { class: 'guide-topic__waits' }, waits),
    ]),
  ]);
}

/**
 * @param {{ viewer: { isGM: boolean, system?: string, ruleset?: any }, phone: boolean,
 *   place: { query: string, chapter: string | null, topic: string | null }, onPlace: (next: any) => void,
 *   onShow: (topic: import('./guide-topics.js').Topic) => void, onTour: () => void }} props
 * `place` is where the reader is. The host keeps it while the guide is closed.
 */
export function GuideBody({ viewer, phone, place, onPlace, onShow, onTour }) {
  const chapters = useMemo(() => chaptersFor(viewer), [viewer.isGM, viewer.system, viewer.ruleset]);
  const { query, topic } = place;
  const chapter = chapters.find((c) => c.id === place.chapter) ?? null;
  const searching = query.trim() !== '';
  const topics = searching ? searchTopics(chapters, query) : chapter?.topics ?? [];

  const list = h('ul', { class: 'guide__topics', key: 'topics' }, topics.map((t) => h(Topic, {
    key: t.id, topic: t, phone, open: t.id === topic, onShow,
    onToggle: () => onPlace({ ...place, topic: t.id === topic ? null : t.id }),
  })));

  return h('div', { class: 'guide' }, [
    h('input', {
      key: 'search', type: 'search', class: 'form-input', placeholder: 'Search the guide', 'aria-label': 'Search the guide', value: query,
      onInput: (e) => onPlace({ ...place, query: e.target.value, topic: null }),
    }),
    h('p', { key: 'count', class: 'sr-only', 'aria-live': 'polite' }, searching ? `${topics.length} found` : ''),
    searching && (topics.length > 0 ? list : h('p', { key: 'none' }, 'Nothing found. Try another word.')),
    !searching && chapter && [
      h('button', { key: 'back', type: 'button', class: 'dbt dbt--sm guide__back', onClick: () => onPlace({ query: '', chapter: null, topic: null }) }, 'All chapters'),
      h('h3', { key: 'title', class: 'guide__chapter-title' }, chapter.title),
      list,
    ],
    !searching && !chapter && [
      h('button', { key: 'tour', type: 'button', class: 'dbt guide__tour', onClick: onTour }, 'Take the tour'),
      h('ul', { key: 'chapters', class: 'guide__chapters' }, chapters.map((c) => h('li', { key: c.id }, h('button', {
        type: 'button', class: 'guide__chapter', onClick: () => onPlace({ query: '', chapter: c.id, topic: null }),
      }, c.title)))),
    ],
  ]);
}
