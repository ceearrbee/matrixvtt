/**
 * Static scan: words from the Matrix protocol and file formats stay out
 * of the text people read. A GM should not see "power level 50", a
 * player should not see "homeserver", and nobody should be told to
 * export "Campaign JSON".
 *
 * The scan covers every source file. It reads the string literals and
 * JSX text left after comments are stripped. A literal with no space is
 * a code token (path, MIME type, key) and is skipped when it holds a
 * slash, dot, underscore or only lower-case letters. "Homeserver:" is a
 * label, so it is scanned.
 *
 * EXCEPTIONS lists the places where the word is the thing being shown
 * or is not UI at all. Each entry names a file, the term, and why.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const TERMS = /power level|json|\(md\)|homeserver|room id/i;

const EXCEPTIONS = {
  'client/ClientManager.js': {
    'power level': 'Error text for the log. The user sees VTTError.getUserMessage().',
  },
  'widget/room-adapter.js': {
    'power level': 'Error and log text. The user sees VTTError.getUserMessage().',
  },
  'ui/sync/ApiStatus.jsx': {
    homeserver: 'Row in the About tab sync status, which is Diagnostics.',
  },
  'ui/sync/DebugBar.jsx': {
    homeserver: 'Debug bar, a Diagnostics tool the GM turns on.',
    'room id': 'Debug bar, a Diagnostics tool the GM turns on.',
  },
  'ui/Settings.jsx': {
    'room id': 'Label inside the collapsed Diagnostics fold of the About tab.',
  },
  'ui/guides/GuideEditor.jsx': {
    json: 'The button and field where a GM writes checks and choices as JSON, which is the feature.',
  },
  'ui/guides/guide-draft.js': {
    json: 'Error text shown beside the JSON field of the guide editor.',
  },
  'ui/setup-persistence.js': {
    'power level': 'Log line. The toast beside it already says "player permissions".',
  },
  'standalone/room-inspector.js': {
    json: 'Developer inspector, stripped from production builds.',
    'power level': 'Developer inspector, stripped from production builds.',
    'room id': 'Developer inspector, stripped from production builds.',
  },
};

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
}

const CODE_TOKEN = /[/.$_|,=]|^[a-z-]+$/;

const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|>[^<>{}\n]+</g;

/** Text a reader could see: string literals and JSX text, minus code tokens. */
function visibleLiterals(src) {
  return [...stripComments(src).matchAll(LITERAL)]
    .map((m) => m[0].replace(/\$\{[^}]*\}/g, ''))
    .filter((text) => {
      const inner = text.slice(1, -1).trim();
      return /\s/.test(inner) || !CODE_TOKEN.test(inner);
    });
}

function sourceFiles(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      if (entry !== '__tests__') sourceFiles(p, acc);
    } else if (/\.(js|jsx)$/.test(entry)) {
      acc.push(p);
    }
  }
  return acc;
}

const files = sourceFiles(srcRoot);

/** Every "file term" pair found in visible text. */
function findings() {
  const found = new Set();
  for (const path of files) {
    const rel = relative(srcRoot, path).split('\\').join('/');
    for (const text of visibleLiterals(readFileSync(path, 'utf8'))) {
      const hit = text.match(new RegExp(TERMS, 'gi')) ?? [];
      for (const term of hit) found.add(`${rel} ${term.toLowerCase()}`);
    }
  }
  return found;
}

describe('visible text avoids protocol and file-format jargon', () => {
  it('scans the whole tree, not an opt-in list of files', () => {
    expect(files.length).toBeGreaterThan(300);
  });

  it('reads labels and sentences but skips paths and MIME types', () => {
    const src = [
      "const a = 'Back up the JSON';",
      "const b = 'application/json';",
      "const c = './rulesets/dnd5e.json';",
      "const d = 'Homeserver';",
      '// a comment about JSON',
      'const e = `Saved ${JSON.stringify(x)} for you`;',
    ].join('\n');
    expect(visibleLiterals(src)).toEqual(["'Back up the JSON'", "'Homeserver'", '`Saved  for you`']);
  });

  it('no visible text uses a banned word outside the exception list', () => {
    const offenders = [...findings()].filter((pair) => {
      const [rel, ...term] = pair.split(' ');
      return !EXCEPTIONS[rel]?.[term.join(' ')];
    });
    expect(offenders).toEqual([]);
  });

  it('every exception still earns its place', () => {
    const found = findings();
    const stale = Object.entries(EXCEPTIONS).flatMap(([rel, terms]) =>
      Object.keys(terms).filter((term) => !found.has(`${rel} ${term}`)).map((term) => `${rel} ${term}`));
    expect(stale).toEqual([]);
  });
});
