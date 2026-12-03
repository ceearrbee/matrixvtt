import { describe, it, expect } from 'vitest';
import { esc } from '../utils/domHelpers.js';
import { renderChatBody, formatSceneRootBody } from '../ui/chat-log-format.js';

const EN = String.fromCharCode(0x2013);
const EM = String.fromCharCode(0x2014);
const TEXT = `1${EN}4 goblins ${EM} run`;

describe('user text keeps its dashes', () => {
  it('esc leaves en and em dashes alone', () => {
    expect(esc(TEXT)).toBe(TEXT);
  });

  it('a plain chat body renders with its dashes', () => {
    expect(renderChatBody(TEXT)).toContain(TEXT);
  });

  it('a scene title renders with its dashes', () => {
    const title = `Session 3 ${EM} The Keep`;
    expect(formatSceneRootBody(title, 'We arrive.')).toContain(title);
  });
});
