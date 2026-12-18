/**
 * One action can hold several uses, such as two attacks. The initiative
 * entry counts what is left of it next to the action's own flag.
 */
export const usesLeftKey = (slotKey) => `${slotKey}_left`;

export const usesLeft = (entry, slotKey) => Number(entry?.[usesLeftKey(slotKey)] ?? 0);
