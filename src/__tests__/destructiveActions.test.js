/**
 * Destructive-action guardrails: Kick / Ban must route through a
 * confirm before the irreversible/social action fires. The confirm copy
 * names the target and uses the danger vocabulary; the action only runs
 * when the user confirms. (Leave confirms inside session.leaveRoom -
 * covered by sessionLeaveRoom.test.js.)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../ui/confirm-dialogs.jsx', () => ({ confirmAsync: vi.fn() }));
import { confirmAsync } from '../ui/confirm-dialogs.jsx';
import { confirmKick, confirmBan, confirmMakeGm } from '../ui/destructive-actions.js';

beforeEach(() => { confirmAsync.mockReset(); });

describe('destructive-action guardrails', () => {
  it('confirmKick opens a danger confirm naming the user, and only kicks on confirm', () => {
    const ui = { kickUser: vi.fn() };
    confirmKick(ui, '@bob:server', 'Bob');

    expect(confirmAsync).toHaveBeenCalledTimes(1);
    const [message, onConfirm, opts] = confirmAsync.mock.calls[0];
    expect(message).toContain('Bob');
    expect(opts).toMatchObject({ title: 'Kick from room', confirmText: 'Kick', confirmClass: 'dbt--danger' });

    // The kick must NOT fire until the user confirms.
    expect(ui.kickUser).not.toHaveBeenCalled();
    onConfirm();
    expect(ui.kickUser).toHaveBeenCalledWith('@bob:server');
  });

  it('confirmKick falls back to the user id when no display name', () => {
    const ui = { kickUser: vi.fn() };
    confirmKick(ui, '@bob:server', '');
    expect(confirmAsync.mock.calls[0][0]).toContain('@bob:server');
  });

  it('confirmBan opens a danger confirm naming the user, and only bans on confirm', () => {
    const ui = { banUser: vi.fn() };
    confirmBan(ui, '@eve:server', 'Eve');

    const [message, onConfirm, opts] = confirmAsync.mock.calls[0];
    expect(message).toContain('Eve');
    expect(opts).toMatchObject({ title: 'Ban from room', confirmText: 'Ban', confirmClass: 'dbt--danger' });
    expect(ui.banUser).not.toHaveBeenCalled();
    onConfirm();
    expect(ui.banUser).toHaveBeenCalledWith('@eve:server');
  });

  it('confirmMakeGm says what a GM sees, and raises the level only on confirm', () => {
    const ui = { widgetManager: { setRoomPowerLevels: vi.fn() } };
    confirmMakeGm(ui, '@bob:server', 'Bob');
    const [message, onConfirm, opts] = confirmAsync.mock.calls[0];
    expect(message).toMatch(/Bob.*hidden tokens.*another Matrix app/);
    expect(opts).toMatchObject({ title: 'Make GM', confirmText: 'Make GM' });
    expect(ui.widgetManager.setRoomPowerLevels).not.toHaveBeenCalled();
    onConfirm();
    expect(ui.widgetManager.setRoomPowerLevels).toHaveBeenCalledWith(['@bob:server']);
  });
});
