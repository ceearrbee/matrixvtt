/**
 * The modal host can tear a confirm down without the dialog's own buttons
 * (closeAllOpenModals, or a second modal that reuses the same id). An
 * await-style caller must still get an answer, or it waits forever.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { confirmed, confirm } from '../ui/confirm-dialogs.jsx';
import { closeAllOpenModals } from '../ui/modal-host.js';

beforeEach(() => { document.body.innerHTML = ''; });

describe('confirm dialogs torn down by the host', () => {
  it('confirmed() resolves false when closeAllOpenModals runs', async () => {
    const answer = confirmed('Leave?', { id: 'tear-down-confirm' });
    expect(document.querySelector('#tear-down-confirm')).not.toBeNull();
    closeAllOpenModals();
    await expect(answer).resolves.toBe(false);
    expect(document.querySelector('#tear-down-confirm')).toBeNull();
  });

  it('confirmed() resolves false when a modal with the same id replaces it', async () => {
    const first = confirmed('First?', { id: 'shared-confirm' });
    const second = confirmed('Second?', { id: 'shared-confirm' });
    await expect(first).resolves.toBe(false);
    document.querySelector('#shared-confirm [data-confirm]').click();
    await expect(second).resolves.toBe(true);
  });

  it('runs onCancel once when the host tears down a callback confirm', () => {
    let cancels = 0;
    confirm('Sure?', () => {}, { id: 'cb-confirm', onCancel: () => { cancels += 1; } });
    closeAllOpenModals();
    closeAllOpenModals();
    expect(cancels).toBe(1);
  });

  it('does not run onCancel after a confirm', () => {
    let cancels = 0;
    confirm('Sure?', () => {}, { id: 'ok-confirm', onCancel: () => { cancels += 1; } });
    document.querySelector('#ok-confirm [data-confirm]').click();
    expect(cancels).toBe(0);
  });
});
