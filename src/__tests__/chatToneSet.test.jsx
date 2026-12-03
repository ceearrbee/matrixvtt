import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { h } from 'preact';
import { CHAT_TONES } from '../ui/chat-tones.js';
import { ChatTonePicker } from '../ui/ChatTonePicker.jsx';

afterEach(cleanup);

describe('chat tones', () => {
  it('offers a short set a player can scan', () => {
    expect(CHAT_TONES.length).toBeLessThanOrEqual(9);
    expect(CHAT_TONES.map((t) => t.name)).toEqual(expect.arrayContaining(['Whispered', 'Shouted']));
  });

  it('a custom tone is a name only, with no colour picker', () => {
    const { container } = render(h(ChatTonePicker, { onClose: () => {} }));
    expect(container.querySelector('input[type="color"]')).toBeNull();
    expect(container.querySelector('[aria-label="Custom tone name"]')).not.toBeNull();
  });
});
