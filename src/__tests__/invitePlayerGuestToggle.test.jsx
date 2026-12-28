/**
 * Invite modal: "Let players join as guests" reads the room's current
 * guest access, writes it through the manager, and warns in plain words.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { showInvitePlayerModal } from '../ui/InvitePlayerModal.jsx';

const state = (rule, guests) => [
  { type: 'm.room.join_rules', content: { join_rule: rule } },
  ...(guests ? [{ type: 'm.room.guest_access', content: { guest_access: guests } }] : []),
];

function makeUI(roomState, setGuestAccess = vi.fn().mockResolvedValue(undefined)) {
  return /** @type {any} */ ({
    state: { settings: { name: 'Game' } },
    _toast: vi.fn(),
    widgetManager: {
      roomId: '!room:hs.example',
      getRoomState: vi.fn().mockResolvedValue(roomState),
      setGuestAccess,
    },
  });
}
const $ = (sel) => /** @type {any} */ (document.querySelector(sel));

afterEach(() => {
  document.querySelectorAll('.modal-overlay').forEach((n) => n.remove());
});

describe('guest access toggle', () => {
  it('is unchecked for a knock room and warns about sign-out and uploads', async () => {
    showInvitePlayerModal(makeUI(state('knock')));
    await vi.waitFor(() => expect($('#guest-access-toggle')).not.toBeNull());
    expect($('#guest-access-toggle').checked).toBe(false);
    expect($('#guest-access-help').textContent).toMatch(/lost on sign-out/);
    expect($('#guest-access-help').textContent).toMatch(/cannot upload images/);
  });

  it('is checked when the room is public and lets guests join', async () => {
    showInvitePlayerModal(makeUI(state('public', 'can_join')));
    await vi.waitFor(() => expect($('#guest-access-toggle').checked).toBe(true));
  });

  it('turns guests on through the manager', async () => {
    const set = vi.fn().mockResolvedValue(undefined);
    const ui = makeUI(state('knock'), set);
    showInvitePlayerModal(ui);
    await vi.waitFor(() => expect($('#guest-access-toggle')).not.toBeNull());
    await vi.waitFor(() => expect(ui.widgetManager.getRoomState).toHaveBeenCalled());
    $('#guest-access-toggle').click();
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith(true));
    await vi.waitFor(() => expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/Guests can now join/), 'success'));
    expect($('#invite-player-link').value).toContain('guests=1');
  });

  it('shows the error and reverts the checkbox when the write fails', async () => {
    const set = vi.fn().mockRejectedValue(new Error('M_FORBIDDEN'));
    showInvitePlayerModal(makeUI(state('knock'), set));
    await vi.waitFor(() => expect($('#guest-access-toggle')).not.toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    $('#guest-access-toggle').click();
    await vi.waitFor(() => expect(document.body.textContent).toMatch(/Could not change guest access/));
    expect($('#guest-access-toggle').checked).toBe(false);
  });
});
