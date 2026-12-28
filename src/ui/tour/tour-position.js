/**
 * Pure placement and lookup for the tour popover: which anchor to use,
 * and where the popover goes so it stays on screen.
 */

const GAP = 10;
const MARGIN = 8;

export function isOnScreen(rect, viewport) {
  return rect.width > 0 && rect.height > 0
    && rect.right > 0 && rect.bottom > 0
    && rect.left < viewport.width && rect.top < viewport.height;
}

/** First element with this `data-tour` id that has a box on screen. */
export function findTourAnchor(doc, id) {
  const view = doc.defaultView;
  const viewport = { width: view.innerWidth, height: view.innerHeight };
  const matches = doc.querySelectorAll(`[data-tour="${id}"]`);
  return [...matches].find((el) => isOnScreen(el.getBoundingClientRect(), viewport)) ?? null;
}

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

/**
 * Below the anchor when it fits, else above, else halfway down inside it.
 * A tall one, such as the map, takes it at its foot, so it covers no card beside it.
 */
export function placePopover(anchor, size, viewport) {
  const maxLeft = viewport.width - size.width - MARGIN;
  const maxTop = viewport.height - size.height - MARGIN;
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - size.height;
  let placement = 'inside';
  let top = clamp((anchor.top + anchor.bottom - size.height) / 2, MARGIN, maxTop);
  if (below <= maxTop && anchor.bottom - anchor.top > viewport.height / 3) {
    top = anchor.bottom - GAP - size.height;
  } else if (below <= maxTop) {
    placement = 'below';
    top = below;
  } else if (above >= MARGIN) {
    placement = 'above';
    top = above;
  }
  const left = clamp(placement === 'inside' ? anchor.left + GAP : anchor.left, MARGIN, maxLeft);
  return { top, left, placement };
}
