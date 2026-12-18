/**
 * Pop-up viewer for handouts AND pages.
 *
 * Replaces the previous two read surfaces (handout ModalFactory modal
 * and Pages right-edge drawer) with a single floating panel that:
 *   - is draggable from its title bar,
 *   - can be opened multiple times (different docs side-by-side),
 *   - doesn't block the underlying map / sheets,
 *   - shares a single rendering pipeline so handouts and pages can't
 *     drift on wikilink handling or chrome.
 *
 * Edit / delete still go through the existing form modals - pop-up
 * is read-only. Wikilink clicks inside the body delegate to the
 * appropriate `ui.show*Preview` handler or open another FloatingDoc
 * for the linked handout/page.
 */

import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { useFocusInAndBack } from './hooks/use-focus-in-and-back.js';
import { openDocsSignal } from '../state/ui-signals.js';
import { handoutsSignal, pagesSignal } from '../state/signals.js';
import { canReadPage } from '../state/reader.js';
import { canReadHandout } from './handout-readers.js';
import { HandoutBody, PageBody } from './FloatingDocBodies.jsx';

export { handleWikilinkClick } from './FloatingDocBodies.jsx';

// Stagger panel positions so multiple opens don't pile up exactly.
const STAGGER_PX = 24;

function pickInitialPosition(index) {
  return {
    x: Math.max(16, 80 + index * STAGGER_PX),
    y: Math.max(16, 60 + index * STAGGER_PX),
  };
}

function FloatingDoc({ ui, descriptor, index }) {
  const headerRef = useRef(null);
  const panelRef = useRef(null);
  const dragState = useRef({ active: false, dx: 0, dy: 0 });
  const initial = pickInitialPosition(index);
  const pos = useRef({ x: initial.x, y: initial.y });
  useFocusInAndBack(panelRef);

  useEffect(() => {
    if (!panelRef.current) return;
    // In the Table look a handout opens over the map, clear of the name cards.
    const map = descriptor.kind === 'handout'
      && panelRef.current.closest('[data-shell="table"]')?.querySelector('.almanac-map')?.getBoundingClientRect();
    if (map) pos.current.x = Math.max(16, map.left + (map.width - panelRef.current.offsetWidth) / 2 + index * STAGGER_PX);
    panelRef.current.style.left = `${pos.current.x}px`;
    panelRef.current.style.top  = `${pos.current.y}px`;
  }, [descriptor.key]);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    dragState.current = {
      active: true,
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    headerRef.current?.setPointerCapture?.(e.pointerId);
    ui.bringDocToFront(descriptor.key);
  };
  const onPointerMove = (e) => {
    if (!dragState.current.active) return;
    const x = Math.max(0, e.clientX - dragState.current.dx);
    const y = Math.max(0, e.clientY - dragState.current.dy);
    pos.current = { x, y };
    if (panelRef.current) {
      panelRef.current.style.left = `${x}px`;
      panelRef.current.style.top  = `${y}px`;
    }
  };
  const onPointerUp = (e) => {
    dragState.current.active = false;
    headerRef.current?.releasePointerCapture?.(e.pointerId);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') ui.closeDoc(descriptor.key);
  };

  // Keyboard-movable: mouse drag has no keyboard equivalent otherwise.
  const KEY_MOVE_PX = 16;
  const moveBy = (dx, dy) => {
    const x = Math.max(0, pos.current.x + dx);
    const y = Math.max(0, pos.current.y + dy);
    pos.current = { x, y };
    if (panelRef.current) {
      panelRef.current.style.left = `${x}px`;
      panelRef.current.style.top  = `${y}px`;
    }
  };
  const onHandleKeyDown = (e) => {
    const delta = {
      ArrowLeft: [-KEY_MOVE_PX, 0], ArrowRight: [KEY_MOVE_PX, 0],
      ArrowUp: [0, -KEY_MOVE_PX], ArrowDown: [0, KEY_MOVE_PX],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    e.stopPropagation();
    moveBy(delta[0], delta[1]);
  };

  // Resolve the target doc from state. Re-evaluated on every render so
  // a remote edit shows up automatically.
  handoutsSignal.value; pagesSignal.value;
  const storedHandout = descriptor.kind === 'handout' ? ui.state.handouts.get(descriptor.id) : null;
  const storedPage = descriptor.kind === 'page' ? ui.state.pages.get(descriptor.id) : null;
  const handout = storedHandout && canReadHandout(ui.state, storedHandout) ? storedHandout : null;
  const page = storedPage && canReadPage(ui.state, storedPage) ? storedPage : null;
  const doc = handout ?? page;

  if (!doc) {
    return h('aside', {
      ref: panelRef,
      class: 'floating-doc',
      style: `--doc-order:${index}`,
      role: 'dialog',
      'aria-label': 'Document not found',
      tabindex: -1,
      onKeyDown,
      onMouseDown: () => ui.bringDocToFront(descriptor.key),
    }, [
      h('header', {
        ref: headerRef,
        class: 'floating-doc__header',
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerUp,
      }, [
        h('button', {
        type: 'button',
        class: 'floating-doc__handle',
        'aria-label': 'Move document window (arrow keys)',
        title: 'Move window: drag, or focus and use arrow keys',
        onKeyDown: onHandleKeyDown,
      }, '⋮⋮'),
        h('span', { class: 'floating-doc__title' }, 'Document missing'),
        h('button', {
          type: 'button',
          class: 'floating-doc__close',
          'aria-label': 'Close',
          title: 'Close',
          onClick: (e) => { e.stopPropagation(); ui.closeDoc(descriptor.key); },
        }, '×'),
      ]),
      h('div', { class: 'floating-doc__body' }, 'This document is no longer available.'),
    ]);
  }

  const title = handout?.title || page?.title || 'Untitled';
  const titleId = `floating-doc-title-${descriptor.key.replace(/[^a-z0-9]/gi, '-')}`;

  return h('aside', {
    ref: panelRef,
    class: `floating-doc${handout ? ' floating-doc--handout' : ''}`,
    style: `--doc-order:${index}`,
    role: 'dialog',
    'aria-labelledby': titleId,
    tabindex: -1,
    onKeyDown,
    onMouseDown: () => ui.bringDocToFront(descriptor.key),
  }, [
    h('header', {
      ref: headerRef,
      class: 'floating-doc__header',
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    }, [
      h('button', {
        type: 'button',
        class: 'floating-doc__handle',
        'aria-label': 'Move document window (arrow keys)',
        title: 'Move window: drag, or focus and use arrow keys',
        onKeyDown: onHandleKeyDown,
      }, '⋮⋮'),
      h('span', { id: titleId, class: 'floating-doc__title' }, title),
      h('button', {
        type: 'button',
        class: 'floating-doc__close',
        'aria-label': 'Close',
        title: 'Close',
        onClick: (e) => { e.stopPropagation(); ui.closeDoc(descriptor.key); },
      }, '×'),
    ]),
    handout
      ? h(HandoutBody, { ui, handout, handoutId: descriptor.id })
      : h(PageBody, { ui, page, pageId: descriptor.id }),
  ]);
}

export function FloatingDocs({ ui }) {
  const docs = openDocsSignal.value;
  handoutsSignal.value; pagesSignal.value;

  // Close docs whose backing handout/page has been deleted. Only docs
  // that resolved at least once close automatically; a doc opened
  // before sync delivers its content keeps the placeholder. Skipped
  // during sync refreshes so a half-applied load cannot eat open docs.
  const resolvedRef = useRef(new Set());
  useEffect(() => {
    if (ui.state.refreshing) return;
    for (const d of docs) {
      const exists = d.kind === 'handout'
        ? ui.state.handouts.has(d.id)
        : ui.state.pages.has(d.id);
      if (exists) {
        resolvedRef.current.add(d.key);
      } else if (resolvedRef.current.has(d.key)) {
        resolvedRef.current.delete(d.key);
        closeDoc(d.key);
      }
    }
  });

  if (!docs.length) return null;

  // The host stays unstyled on purpose: every panel inside is
  // fixed-positioned, and a positioned host with a z-index would open a
  // stacking context that pins them all under the chrome at --z-panel.
  return h('div', { class: 'floating-docs' },
    docs.map((d, i) => h(FloatingDoc, { key: d.key, ui, descriptor: d, index: i })),
  );
}

export function openDoc(kind, id) {
  const key = `${kind}:${id}`;
  const list = openDocsSignal.value;
  if (list.some((d) => d.key === key)) {
    // Already open - just bring to front.
    bringDocToFront(key);
    return;
  }
  openDocsSignal.value = [...list, { key, kind, id }];
}

export function closeDoc(key) {
  openDocsSignal.value = openDocsSignal.value.filter((d) => d.key !== key);
}

export function closeAllDocs() {
  openDocsSignal.value = [];
}

export function bringDocToFront(key) {
  const list = openDocsSignal.value;
  const item = list.find((d) => d.key === key);
  if (!item) return;
  if (list[list.length - 1] === item) return;
  openDocsSignal.value = [...list.filter((d) => d !== item), item];
}
