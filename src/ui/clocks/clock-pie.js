// A clock face is drawn in a 100 by 100 box, wedges starting at twelve o'clock.
const CENTRE = 50;
const RADIUS = 48;

const round = (n) => Math.round(n * 100) / 100;

function pointAt(fraction) {
  const angle = fraction * 2 * Math.PI;
  return `${round(CENTRE + RADIUS * Math.sin(angle))} ${round(CENTRE - RADIUS * Math.cos(angle))}`;
}

/** One SVG path per segment, the first `filled` of them marked filled. */
export function clockSlices(segments, filled) {
  return Array.from({ length: segments }, (_, i) => ({
    d: `M${CENTRE} ${CENTRE} L${pointAt(i / segments)} A${RADIUS} ${RADIUS} 0 0 1 ${pointAt((i + 1) / segments)} Z`,
    filled: i < filled,
  }));
}

export function clockLabel({ name, filled, segments }) {
  return `${name}: ${filled} of ${segments}`;
}
