/**
 * Escape inside a help popover closes the popover and leaves the dialog
 * around it open. Modal listens on document in the capture phase, so the
 * popover has to see the key first.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { h } from 'preact';
import { Modal } from '../ui/Modal.jsx';
import { HelpIcon } from '../ui/HelpIcon.jsx';

afterEach(cleanup);

describe('Escape in a help popover inside a modal', () => {
  it('closes the popover and keeps the modal open', () => {
    const onClose = vi.fn();
    const { container } = render(
      h(Modal, { id: 'm', title: 'T', onClose }, h(HelpIcon, { term: 'fog' })),
    );
    act(() => container.querySelector('button.help-icon').click());
    expect(container.querySelector('.help-popover')).toBeTruthy();

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

    expect(container.querySelector('.help-popover')).toBe(null);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a second Escape closes the modal', () => {
    const onClose = vi.fn();
    const { container } = render(
      h(Modal, { id: 'm', title: 'T', onClose }, h(HelpIcon, { term: 'fog' })),
    );
    act(() => container.querySelector('button.help-icon').click());
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
