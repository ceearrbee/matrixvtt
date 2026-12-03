// Drag announcements name the combatants, not dnd-kit's internal ids.
import { describe, it, expect } from 'vitest';
import { initiativeDragAnnouncements } from '../ui/combat/initiative-announcements.js';

const names = { t1: 'Kael', t2: 'Mira' };
const a = initiativeDragAnnouncements((id) => names[id]);

describe('initiativeDragAnnouncements', () => {
  it('names who is picked up, passed over, dropped and put back', () => {
    expect(a.onDragStart({ active: { id: 't1' } })).toBe('Picked up Kael.');
    expect(a.onDragOver({ active: { id: 't1' }, over: { id: 't2' } })).toBe('Kael is over Mira.');
    expect(a.onDragEnd({ active: { id: 't1' }, over: { id: 't2' } })).toBe('Kael moved to Mira\'s place.');
    expect(a.onDragCancel({ active: { id: 't1' } })).toBe('Kael put back.');
  });

  it('treats a drop outside the list or on itself as put back', () => {
    expect(a.onDragOver({ active: { id: 't1' }, over: null })).toBe('Kael is outside the list.');
    expect(a.onDragEnd({ active: { id: 't1' }, over: null })).toBe('Kael put back.');
    expect(a.onDragEnd({ active: { id: 't1' }, over: { id: 't1' } })).toBe('Kael put back.');
  });
});
