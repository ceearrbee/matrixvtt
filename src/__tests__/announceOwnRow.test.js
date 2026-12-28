/** The sender's own message is not echoed into their log, so an announcement needs a row there. */
import { describe, it, expect, vi } from 'vitest';
import { handleAnnounce } from '../ui/state-updater.js';
import { LOG_KINDS } from '../utils/constants.js';

describe('handleAnnounce', () => {
  it('writes the line in the log of the person who caused it, with names escaped', () => {
    const ui = { _log: vi.fn() };
    handleAnnounce(ui, { detail: { message: '<b>Sora</b> must roll a save' } });
    expect(ui._log).toHaveBeenCalledWith(LOG_KINDS.COMBAT, '&lt;b&gt;Sora&lt;/b&gt; must roll a save');
  });

  it('leaves a line with an action to its card, unless the chat lines are off', () => {
    const ui = (on) => ({ _log: vi.fn(), state: { settings: { performance: { enable_chat_announcements: on } } } });
    const [posted, off] = [ui(true), ui(false)];
    const detail = { message: 'Sora must roll a save', action: { type: 'request' } };
    handleAnnounce(posted, { detail });
    handleAnnounce(off, { detail });
    expect(posted._log).not.toHaveBeenCalled();
    expect(off._log).toHaveBeenCalledTimes(1);
  });
});
