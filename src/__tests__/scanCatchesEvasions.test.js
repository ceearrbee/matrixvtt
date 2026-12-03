import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/scan-bad-patterns.sh');

function scanWith(files) {
  const root = mkdtempSync(join(tmpdir(), 'scan-evasion-'));
  try {
    for (const dir of ['scripts', 'src', 'docs', '.github']) mkdirSync(join(root, dir), { recursive: true });
    copyFileSync(SCRIPT, join(root, 'scripts', 'scan-bad-patterns.sh'));
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    try {
      execFileSync('bash', [join(root, 'scripts', 'scan-bad-patterns.sh')], { encoding: 'utf8' });
      return { code: 0, out: '' };
    } catch (e) {
      return { code: e.status, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const EVASIONS = {
  'eval with extra spacing': ['src/a.js', 'new  Function(code);\n'],
  'Function called without new': ['src/a.js', 'Function(code)();\n'],
  'eval with a space before the paren': ['src/a.js', 'eval (code);\n'],
  'console.log with a space': ['src/map/a.js', 'console.log (x);\n'],
  'console.log in a file named logger.js outside utils': ['src/map/plant/logger.js', 'console.log(x);\n'],
  'window.ui in a file named app.js outside src root': ['src/map/plant/app.js', 'window.ui.openThing();\n'],
  'window ui by computed key': ['src/a.js', "window['ui'].openThing();\n"],
  'globalThis.ui': ['src/a.js', 'globalThis.ui.openThing();\n'],
  'JSON round-trip with a space': ['src/a.js', 'const y = JSON.parse( JSON.stringify(x));\n'],
  'account data with a space': ['src/a.js', "sdk.setAccountData ('k', {});\n"],
  'avatar by computed key': ['src/a.js', "sdk['setAvatarUrl']('mxc://x');\n"],
  'canEditRoomState behind an await in a comment': ['src/a.js', 'if (/* await later */ sm.canEditRoomState()) go();\n'],
  'eval in an HTML entry page': ['app.html', '<script>eval(location.hash.slice(1));</script>\n'],
  'innerHTML in an HTML entry page': ['index.html', '<script>document.body.innerHTML = location.search;</script>\n'],
};

describe('scan-bad-patterns.sh catches evasive spellings', () => {
  for (const [name, [path, text]] of Object.entries(EVASIONS)) {
    it(name, () => {
      const { code, out } = scanWith({ [path]: text });
      expect(code, out).not.toBe(0);
    });
  }

  it('still allows the logger modules to call console', () => {
    const { code, out } = scanWith({
      'src/utils/logger.js': 'console.log(x);\n',
      'src/utils/remoteLogger.js': 'console.log(x);\n',
    });
    expect(code, out).toBe(0);
  });

  it('still allows the entry points to read window.ui', () => {
    const { code, out } = scanWith({ 'src/app.js': 'window.ui = ui;\n', 'src/app-client.js': 'window.ui = ui;\n' });
    expect(code, out).toBe(0);
  });
});
