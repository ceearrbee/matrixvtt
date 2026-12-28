/** Classic plays the same evening, with its own way of doing a step where it has one. */
export function inClassicLook(steps, changes) {
  const unknown = Object.keys(changes).filter((name) => !steps.some((s) => s.name === name));
  if (unknown.length > 0) throw new Error(`No step is called ${unknown.join(', ')}`);
  return steps.filter((s) => changes[s.name] !== null).map((s) => ({ ...s, run: changes[s.name] ?? s.run }));
}
