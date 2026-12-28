import { describe, it, expect } from 'vitest';
import { formatChatLogEntry } from '../ui/chat-log-format.js';

function entry(over) {
  return formatChatLogEntry({
    body: 'hello',
    msgtype: 'm.text',
    senderName: 'Aria',
    whisperToName: null,
    personaName: null,
    isSceneRoot: false,
    sceneTitle: null,
    visibility: {},
    fmt: {},
    ...over,
  });
}

describe('formatChatLogEntry', () => {
  it('a plain message is a say line with the sender in bold', () => {
    expect(entry({})).toEqual({ kind: 'chat', html: '<b>Aria</b>: hello' });
  });

  it('an aside names both ends and escapes the body as text', () => {
    const { kind, html } = entry({ whisperToName: 'Kael', body: '<i>psst</i>' });
    expect(kind).toBe('chat');
    expect(html).toBe('<b>Aria</b>, aside to <b>Kael</b>: &lt;i&gt;psst&lt;/i&gt;');
  });

  it('an emote is an italic describe line', () => {
    expect(entry({ msgtype: 'm.emote', body: 'waves' })).toEqual({ kind: 'chat', html: '<i>* <b>Aria</b> waves</i>' });
  });

  it('a notice is an out-of-character line', () => {
    const { kind, html } = entry({ msgtype: 'm.notice', body: 'brb' });
    expect(kind).toBe('chat');
    expect(html).toBe('<span class="log-entry--ooc">Out of character, <b>Aria</b>: brb</span>');
  });

  it('a scene root is a chapter break carrying its title', () => {
    const { kind, html } = entry({ isSceneRoot: true, sceneTitle: 'The Docks', body: 'Fog rolls in.' });
    expect(kind).toBe('scene');
    expect(html).toContain('The Docks');
    expect(html).toContain('Fog rolls in.');
  });

  it('GM-only say and notice lines carry the GM-only tag', () => {
    const visibility = { vtt_visibility: 'gm' };
    expect(entry({ visibility }).html).toContain('[GM only]');
    expect(entry({ visibility, msgtype: 'm.notice' }).html).toContain('[GM only]');
  });

  it('escapes the sender name', () => {
    expect(entry({ senderName: '<b>x' }).html).toContain('&lt;b&gt;x');
  });
});
