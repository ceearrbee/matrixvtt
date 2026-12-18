/**
 * A chat group's header names the sender, so the body does not open with
 * the same name on a line of its own ("GM (crb)" then "crb:").
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, h } from 'preact';
import { LogPanel } from '../ui/LogPanel.jsx';
import { withoutSpeakerPrefix, formatSayLogBody } from '../ui/chat-log-format.js';
import { logVersionSignal, replyContextSignal } from '../state/ui-signals.js';
import { reactionsSignal } from '../state/signals.js';

describe('withoutSpeakerPrefix', () => {
  it('drops a name the header already contains', () => {
    expect(withoutSpeakerPrefix('<b>crb</b>: <p>One</p>', 'GM (crb)')).toBe('<p>One</p>');
    expect(withoutSpeakerPrefix('<b>Aria</b>: hi', 'Aria (alice)')).toBe('hi');
  });

  it('keeps a name the header does not contain', () => {
    expect(withoutSpeakerPrefix('<b>Sora</b>: hi', 'GM (crb)')).toBe('<b>Sora</b>: hi');
  });

  it('matches an escaped name', () => {
    const html = formatSayLogBody("O'Neil", 'hi');
    expect(withoutSpeakerPrefix(html, "O'Neil (on)")).toBe('hi');
  });

  it('leaves bodies without a speaker prefix alone', () => {
    expect(withoutSpeakerPrefix('hello', 'GM (crb)')).toBe('hello');
    expect(withoutSpeakerPrefix('<b>Bold</b> text', 'Bold (x)')).toBe('<b>Bold</b> text');
    expect(withoutSpeakerPrefix('<b>crb</b>: x', null)).toBe('<b>crb</b>: x');
  });
});

describe('Story chat group', () => {
  let host;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    reactionsSignal.value = new Map();
    replyContextSignal.value = null;
    logVersionSignal.value = 0;
  });
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  const show = (html) => {
    const ui = {
      activityLog: [{ eventId: 'e1', kind: 'chat', sender: '@crb:hs', ts: '12:00', text: 'x', html }],
      state: { isGM: () => true, roomMembers: [{ userId: '@crb:hs', displayname: 'GM (crb)' }] },
      widgetManager: { userId: '@crb:hs' },
      _logSearch: '',
      _logFilter: 'all',
    };
    render(h(LogPanel, { ui }), host);
    return host.querySelector('.log-group');
  };

  it('opens with the read-aloud text, not the sender name', () => {
    const group = show(formatSayLogBody('crb', 'The steps end at a low stone room.\n\nA woman looks up.'));
    expect(group.querySelector('.log-group__name').textContent).toBe('GM (crb)');
    expect(group.querySelector('.log-body').textContent.trim()).toMatch(/^The steps end/);
    expect(group.textContent.match(/crb/g)).toHaveLength(1);
  });

  it('keeps a speaker name the header does not carry', () => {
    const group = show(formatSayLogBody('Sora', 'Hello.'));
    expect(group.querySelector('.log-body').textContent).toContain('Sora');
  });
});
