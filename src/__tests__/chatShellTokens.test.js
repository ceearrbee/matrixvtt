/**
 * Chat-shell tokens: motion and elevation scales live in
 * chat-shell-tokens.css, imported after the themes. Colours come straight
 * from the theme's --color-* contract, with no parallel palette.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(import.meta.dirname, '../..');
const TOKENS = readFileSync(resolve(ROOT, 'src/themes/chat-shell-tokens.css'), 'utf8');
const STYLES = readFileSync(resolve(ROOT, 'src/styles.css'), 'utf8');

describe('chat-shell tokens', () => {
  it('defines the motion and elevation scales used by popups & chips', () => {
    const required = [
      '--ease-standard', '--ease-emphasized',
      '--ease-decelerate', '--ease-accelerate',
      '--elev-1', '--elev-2', '--elev-3',
      '--chrome-hairline',
    ];
    for (const v of required) {
      expect(TOKENS, `missing ${v}`).toContain(v + ':');
    }
  });

  it('no stylesheet keeps a parallel --md-* palette', () => {
    expect(TOKENS).not.toMatch(/--md-/);
    expect(STYLES).not.toMatch(/var\(--md-/);
  });

  it('src/styles.css imports the bridge file after every theme file', () => {
    const themeImports = [
      './themes/dark.css',
      './themes/light.css',
      './themes/high-contrast.css',
      './themes/nondescript.css',
    ];
    const bridgeImport = './themes/chat-shell-tokens.css';
    const bridgeIdx = STYLES.indexOf(bridgeImport);
    expect(bridgeIdx, 'bridge import missing from src/styles.css').toBeGreaterThan(0);
    for (const t of themeImports) {
      const idx = STYLES.indexOf(t);
      expect(idx, `theme import missing: ${t}`).toBeGreaterThan(0);
      expect(idx, `bridge must import after ${t}`).toBeLessThan(bridgeIdx);
    }
  });

  it('src/styles.css imports the chat-shell rules file after the token bridge', () => {
    const bridgeIdx = STYLES.indexOf('./themes/chat-shell-tokens.css');
    const rulesIdx = STYLES.indexOf('./themes/chat-shell.css');
    expect(rulesIdx, 'chat-shell.css import missing from src/styles.css')
      .toBeGreaterThan(0);
    expect(rulesIdx, 'chat-shell.css must import after chat-shell-tokens.css')
      .toBeGreaterThan(bridgeIdx);
  });
});

describe('one radius scale', () => {
  it('no stylesheet reads the retired --radius-* aliases', () => {
    const css = ['../styles.css', '../themes/chat-shell.css', '../themes/components.css', '../themes/chat-shell-tokens.css']
      .map((f) => readFileSync(new URL(f, import.meta.url), 'utf8'))
      .join('\n');
    expect(css).not.toMatch(/var\(--radius-/);
  });
});
