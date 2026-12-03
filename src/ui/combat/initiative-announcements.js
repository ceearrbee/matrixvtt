/** Screen reader text for dragging initiative rows; `nameOf(id)` gives a combatant's name. */
export function initiativeDragAnnouncements(nameOf) {
  const putBack = ({ active }) => `${nameOf(active.id)} put back.`;
  return {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) => (over
      ? `${nameOf(active.id)} is over ${nameOf(over.id)}.`
      : `${nameOf(active.id)} is outside the list.`),
    onDragEnd: ({ active, over }) => (over && over.id !== active.id
      ? `${nameOf(active.id)} moved to ${nameOf(over.id)}'s place.`
      : putBack({ active })),
    onDragCancel: putBack,
  };
}
