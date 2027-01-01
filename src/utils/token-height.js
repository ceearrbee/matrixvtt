/** Feet above the ground, below it as a minus. A token that says nothing stands on it. */
export const heightOf = (token) => (Number.isFinite(token?.elevation) ? token.elevation : 0);

/** The height in words, or null on the ground. */
export function heightWords(token) {
  const height = heightOf(token);
  return height === 0 ? null : `${Math.abs(height)} ft ${height > 0 ? 'up' : 'down'}`;
}
