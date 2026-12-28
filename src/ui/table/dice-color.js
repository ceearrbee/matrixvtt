/** The colour of a die, and of the paint in its numbers. */

/** True when white paint would have less than 3 to 1 contrast on the die. */
export function darkInk(color) {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color ?? '');
  if (!hex) return false;
  const [r, g, b] = hex.slice(1).map((part) => (parseInt(part, 16) / 255) ** 2.2);
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3;
}

export const dieStyle = (color) => (color ? { '--die': color, ...(darkInk(color) && { '--die-ink': 'var(--table-die-dark)' }) } : undefined);

/** A grey as bright as the light on the face, 0 to 255. */
export function paint(light, dark) {
  const grey = Math.round(dark ? 12 + light * 0.15 : Math.min(246, 120 + light * 0.95));
  return `rgb(${grey} ${grey} ${grey})`;
}
