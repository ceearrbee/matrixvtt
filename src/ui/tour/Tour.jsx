/**
 * Anchored popover that walks the steps of a tour. Each step points at
 * the element carrying its `data-tour` id; a step whose element is not
 * on screen is left out, and the count covers only the steps shown.
 * With `prepare`, which may bring an element on screen, only steps whose
 * element is missing from the page are left out at the start.
 * The popover is non-modal so the reader can try the element it points
 * at: focus moves to it on each step but is never trapped.
 */
import { h } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { findTourAnchor, placePopover } from './tour-position.js';
import { focusTourEnd } from './tour-focus.js';
import { tourRunningSignal, endTour } from './tour-state.js';

const IN_FRONT = '.modal-overlay, .floating-popup, .open-thing, .fog-strip, .full-sheet';
const FALLBACK_SIZE = { width: 320, height: 160 };

const inDocument = (id) => document.querySelector(`[data-tour="${id}"]`);

/**
 * @param {{ steps: readonly any[], onEnd: () => void, prepare?: (step: any) => void,
 *   skipLabel?: string, doneLabel?: string }} props `steps` is read once, when the tour starts
 */
export function Tour({ steps, onEnd, prepare, skipLabel = 'Skip tour', doneLabel = 'Done' }) {
  // Resolve shown steps post-commit so siblings that swap in the same tick
  // (e.g. TourOffer -> NextSteps) are present in the DOM before filtering.
  const [shown, setShown] = useState(() => (prepare ? steps.filter((s) => inDocument(s.anchor)) : steps));
  const [ready, setReady] = useState(!!prepare);
  const [index, setIndex] = useState(0);
  const [place, setPlace] = useState(null);
  const direction = useRef(1);
  const popoverRef = useRef(null);
  const anchorRef = useRef(null);
  const finishRef = useRef(null);
  const step = ready ? shown[index] : undefined;
  const isLast = index === shown.length - 1;

  useLayoutEffect(() => {
    if (ready) return;
    const filtered = steps.filter((s) => findTourAnchor(document, s.anchor));
    setShown(filtered);
    setReady(true);
  }, []);

  // Every way out of a running tour hands focus to the last step's element.
  const finish = () => {
    focusTourEnd(anchorRef.current);
    onEnd();
  };
  finishRef.current = finish;

  useEffect(() => {
    if (ready && shown.length === 0) onEnd();
  }, [ready, shown]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || !popoverRef.current) return;
      // A dialog or paper with the focus closes first.
      if (e.target instanceof Element && e.target.closest(IN_FRONT)) return;
      e.preventDefault();
      e.stopPropagation();
      finishRef.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const pointAt = () => {
    const anchor = findTourAnchor(document, step.anchor);
    if (!anchor) {
      const next = index + direction.current;
      if (next < 0 || next >= shown.length) finishRef.current();
      else setIndex(next);
      return undefined;
    }
    anchorRef.current = anchor;
    anchor.setAttribute('data-tour-active', '');
    anchor.scrollIntoView?.({ block: 'nearest' });
    const measure = () => {
      const box = popoverRef.current?.getBoundingClientRect();
      const size = box?.width ? box : FALLBACK_SIZE;
      setPlace(placePopover(
        anchor.getBoundingClientRect(),
        size,
        { width: window.innerWidth, height: window.innerHeight },
      ));
    };
    measure();
    // The offer that started the tour unmounts in the same tick and moves the layout.
    const frame = requestAnimationFrame(measure);
    popoverRef.current?.focus();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(frame);
      anchor.removeAttribute('data-tour-active');
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  };

  useLayoutEffect(() => {
    if (!step) return undefined;
    if (!prepare) return pointAt();
    prepare(step);
    // The shell draws what `prepare` changed before the next frame.
    let stop;
    const frame = requestAnimationFrame(() => { stop = pointAt(); });
    return () => { cancelAnimationFrame(frame); stop?.(); };
  }, [step]);

  if (!step) return null;
  const go = (delta) => {
    direction.current = delta;
    setIndex(index + delta);
  };
  return h('div', {
    ref: popoverRef,
    class: 'tour-popover',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-labelledby': 'tour-title',
    'aria-describedby': 'tour-body',
    tabindex: -1,
    'data-placement': place?.placement,
    style: `top: ${place?.top ?? 0}px; left: ${place?.left ?? 0}px;${place ? '' : ' opacity: 0;'}`,
  }, [
    h('h2', { id: 'tour-title', class: 'tour-popover__title' }, step.title),
    h('p', { id: 'tour-body', class: 'tour-popover__body' }, step.body),
    h('div', { class: 'tour-popover__footer' }, [
      shown.length > 1 && h('span', { class: 'tour-popover__count' }, `${index + 1} of ${shown.length}`),
      shown.length > 1 && h('button', { type: 'button', class: 'dbt dbt--sm', onClick: finish }, skipLabel),
      index > 0 && h('button', {
        type: 'button', class: 'dbt dbt--sm', onClick: () => go(-1),
      }, 'Back'),
      h('button', {
        type: 'button',
        class: 'dbt dbt--sm btn-primary',
        onClick: isLast ? finish : () => go(1),
      }, isLast ? doneLabel : 'Next'),
    ]),
  ]);
}

/** Mounted once in a shell, with that shell's steps. Runs them when a tour starts. */
export function TourHost({ steps, prepare = undefined }) {
  return tourRunningSignal.value ? h(Tour, { steps, prepare, onEnd: endTour }) : null;
}
