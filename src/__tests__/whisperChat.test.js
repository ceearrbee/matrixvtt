/**
 * Whisper: a chat message addressed to one user
 *
 * A whisper is an ordinary room message that carries a `whisper_to` field
 * with the target userId. MatrixVTT shows it only when the viewer is the
 * sender OR the recipient; any member can still read it elsewhere.
 *
 * Formatting: whisper messages render with a "whisper" indicator.
 */

import { describe, it, expect } from 'vitest';
import { isWhisperVisible } from '../ui/chat-helpers.js';

describe('isWhisperVisible', () => {
  const myUserId = '@me:home.org';

  it('always shows non-whisper messages', () => {
    expect(isWhisperVisible({ body: 'hello' }, myUserId)).toBe(true);
  });

  it('shows whisper when I am the sender', () => {
    expect(isWhisperVisible(
      { body: 'secret', sender: myUserId, whisper_to: '@alice:home.org' },
      myUserId
    )).toBe(true);
  });

  it('shows whisper when I am the recipient', () => {
    expect(isWhisperVisible(
      { body: 'secret', sender: '@alice:home.org', whisper_to: myUserId },
      myUserId
    )).toBe(true);
  });

  it('hides whisper when I am neither sender nor recipient', () => {
    expect(isWhisperVisible(
      { body: 'secret', sender: '@alice:home.org', whisper_to: '@bob:home.org' },
      myUserId
    )).toBe(false);
  });
});
