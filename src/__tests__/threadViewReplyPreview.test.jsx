/**
 * Sending a reply from a thread sets the reply context with a plain-text
 * preview of the root: log text is stored escaped and must be decoded.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { replyContextSignal } from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';

vi.mock('../ui/chat-send.js', () => ({ sendChatMessage: vi.fn().mockResolvedValue(undefined) }));
import { ThreadView } from '../ui/ThreadView.jsx';

describe('ThreadView reply preview', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    reactionsSignal.value = new Map();
    replyContextSignal.value = null;
  });
  afterEach(() => {
    render(null, host);
    host.remove();
    replyContextSignal.value = null;
  });

  it('decodes entities in the root text', async () => {
    const ui = {
      activityLog: [
        { kind: 'chat', html: 'x', text: 'Bran&#39;s &lt;axe&gt;', ts: '12:00', eventId: '$root', sender: '@alice:m', threadOf: null },
      ],
    };
    render(h(ThreadView, { ui, rootEventId: '$root' }), host);

    const input = host.querySelector('.thread-view__reply-input input, .thread-view__reply-input textarea');
    await act(async () => {
      input.value = 'ok';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      host.querySelector('.thread-view__reply-input').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(replyContextSignal.value.rootPreview).toBe("Bran's <axe>");
  });

  it('offers the reply form when the root is not in the log and an empty text is given', () => {
    render(h(ThreadView, { ui: { activityLog: [] }, rootEventId: '$anchor', emptyText: 'No comments yet.' }), host);
    expect(host.textContent).toContain('No comments yet.');
    expect(host.querySelector('.thread-view__reply-input input')).not.toBeNull();
  });
});
