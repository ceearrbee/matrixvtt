/** What a GM's first paper asks for. Null once the group is under way. */
export function dayOneStep({ wrote, memberCount }) {
  if (memberCount > 1) return null;
  return wrote ? 'invite' : 'begin';
}
