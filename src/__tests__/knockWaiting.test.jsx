/**
 * After a join request goes out, the player lands on a waiting view that
 * names the room and says what happens next, instead of the campaigns
 * page with a one-line notice. The GM answers a knock by inviting the
 * player, so the view watches the player's invites and offers the join
 * when the invite for this room arrives.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor, act } from '@testing-library/preact';
import { h } from 'preact';

const polling = vi.hoisted(() => ({ onInvites: null, start: null }));
vi.mock('../standalone/discovery/invite-polling.js', () => ({
  startInvitePolling: vi.fn((app, _client, onInvites) => {
    polling.onInvites = onInvites;
    app.inviteAbort = new AbortController();
  }),
  stopInvitePolling: vi.fn(),
}));
vi.mock('../standalone/session.js', () => ({ enterRoom: vi.fn(async () => {}) }));

import { KnockWaiting } from '../standalone/KnockWaiting.jsx';
import { enterRoom } from '../standalone/session.js';
import { loadKnockedRoom, saveKnockedRoom } from '../standalone/pending-invite.js';

function makeApp(invites = []) {
  return /** @type {any} */ ({
    auth: { client: { getInvitedRooms: vi.fn(async () => invites), getOwnMembership: vi.fn(async () => null) } },
    showScreen: vi.fn(),
    setError: vi.fn(),
    inviteAbort: null,
  });
}

const knock = (overrides = {}) => ({ roomId: '!r:hs', name: 'Lich Campaign', target: '!r:hs', via: ['hs'], ...overrides });

describe('KnockWaiting', () => {
  beforeEach(() => { polling.onInvites = null; vi.mocked(enterRoom).mockClear(); });
  afterEach(cleanup);

  it('names the room and says what happens next', () => {
    const { container } = render(h(KnockWaiting, { app: makeApp(), knock: knock() }));
    const text = container.textContent;
    expect(text).toContain('Your request to join "Lich Campaign" was sent.');
    expect(text).toMatch(/GM sees it and can let you in/);
    expect(text).toMatch(/Pending invites/);
    expect(text).toMatch(/keep this page open/i);
  });

  it('names a room by its alias when it has no readable name', () => {
    const { container } = render(h(KnockWaiting, {
      app: makeApp(), knock: knock({ name: '!r:hs', target: '#lich:hs' }),
    }));
    expect(container.textContent).toContain('"#lich:hs"');
  });

  it('falls back to plain words when all it has is a room id', () => {
    const { container } = render(h(KnockWaiting, { app: makeApp(), knock: knock({ name: '!r:hs' }) }));
    expect(container.textContent).toContain('Your request to join this campaign was sent.');
    expect(container.textContent).not.toContain('!r:hs');
  });

  it('goes back to the campaigns page', () => {
    const app = makeApp();
    const { getByRole } = render(h(KnockWaiting, { app, knock: knock() }));
    fireEvent.click(getByRole('button', { name: 'Back to campaigns' }));
    expect(app.showScreen).toHaveBeenCalledWith('discovery');
  });

  it('offers the join when the invite for this room arrives', async () => {
    const app = makeApp();
    const { container, getByRole, queryByRole } = render(h(KnockWaiting, { app, knock: knock() }));
    await waitFor(() => expect(app.auth.client.getInvitedRooms).toHaveBeenCalled());
    expect(queryByRole('button', { name: /^Join/ })).toBeNull();

    // The invites come from the watch's reply: Synapse caches identical /sync replies, so a refetch can predate them.
    polling.onInvites([{ roomId: '!other:hs', name: 'Other' }, { roomId: '!r:hs', name: 'Lich Campaign' }]);
    await waitFor(() => expect(container.textContent).toContain('The GM let you in'));
    fireEvent.click(getByRole('button', { name: 'Join "Lich Campaign"' }));
    expect(enterRoom).toHaveBeenCalledWith(app, '!r:hs', 'Lich Campaign');
  });

  it('sees an invite that landed before the watch started', async () => {
    const app = makeApp([{ roomId: '!r:hs', name: 'Lich Campaign' }]);
    const { container } = render(h(KnockWaiting, { app, knock: knock() }));
    await waitFor(() => expect(container.textContent).toContain('The GM let you in'));
  });

  describe('when the invite check fails', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
    afterEach(() => { vi.useRealTimers(); });

    it('tries again later instead of waiting forever', async () => {
      const app = makeApp();
      app.auth.client.getInvitedRooms
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue([{ roomId: '!r:hs', name: 'Lich Campaign' }]);
      const { container } = render(h(KnockWaiting, { app, knock: knock() }));
      await vi.advanceTimersByTimeAsync(0);
      expect(container.textContent).not.toContain('The GM let you in');
      await vi.advanceTimersByTimeAsync(10_000);
      expect(app.auth.client.getInvitedRooms).toHaveBeenCalledTimes(2);
      expect(container.textContent).toContain('The GM let you in');
    });

    it('stops retrying once the view is gone', async () => {
      const app = makeApp();
      app.auth.client.getInvitedRooms.mockRejectedValue(new Error('offline'));
      const { unmount } = render(h(KnockWaiting, { app, knock: knock() }));
      await vi.advanceTimersByTimeAsync(0);
      unmount();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(app.auth.client.getInvitedRooms).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps waiting when the invites are for other rooms', async () => {
    const app = makeApp([{ roomId: '!other:hs', name: 'Other' }]);
    const { container } = render(h(KnockWaiting, { app, knock: knock() }));
    polling.onInvites([{ roomId: '!other:hs', name: 'Other' }]);
    await waitFor(() => expect(app.auth.client.getInvitedRooms).toHaveBeenCalled());
    expect(container.textContent).not.toContain('The GM let you in');
  });

  it('says when the GM did not let the player in, and asks again', async () => {
    saveKnockedRoom({ ...knock(), userId: '@me:hs' });
    const app = makeApp();
    app.auth.client.getOwnMembership.mockResolvedValue('leave');
    const { container, getByRole } = render(h(KnockWaiting, { app, knock: knock() }));
    await waitFor(() => expect(container.textContent).toContain('The GM did not let you in'));
    fireEvent.click(getByRole('button', { name: 'Ask again' }));
    expect(app.showScreen).toHaveBeenCalledWith('discovery');
    expect(enterRoom).toHaveBeenCalledWith(app, '!r:hs', 'Lich Campaign', false, ['hs']);
    fireEvent.click(getByRole('button', { name: 'Back to campaigns' }));
    expect(loadKnockedRoom('@me:hs')).toBeNull();
  });

  it('hears the refusal later, while the page stays open', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const app = makeApp();
      const { container } = render(h(KnockWaiting, { app, knock: knock() }));
      await vi.advanceTimersByTimeAsync(0);
      expect(container.textContent).toContain('Request sent');
      app.auth.client.getOwnMembership.mockResolvedValue('leave');
      await vi.advanceTimersByTimeAsync(10_000);
      expect(container.textContent).toContain('The GM did not let you in');
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops watching when it goes away, without touching a later watcher', () => {
    const app = makeApp();
    const { unmount } = render(h(KnockWaiting, { app, knock: knock() }));
    const mine = app.inviteAbort;
    act(() => { unmount(); });
    expect(mine.signal.aborted).toBe(true);
  });
});
