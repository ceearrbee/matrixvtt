/**
 * Every absolute origin in the shipped files is a known link, namespace or
 * switched-off call, and the remote logger's endpoint is not in the build.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync, existsSync, statSync } from 'fs';
import { resolve, join, relative } from 'path';

const DIST = resolve(import.meta.dirname, '../..', 'dist');
const SCANNED = /\.(js|css|html|json|webmanifest)$/;

const KNOWN_ORIGINS = new Set([
  // matrix-js-sdk parses relative URLs against a loopback base.
  '127.0.0.1',
  'ambientcg.com',
  'apocalypse-world.com',
  'app.element.io',
  'ceearrbee.github.io',
  'creativecommons.org',
  'dnd.wizards.com',
  'fate-srd.com',
  'game-icons.net',
  'github.com',
  'konvajs.org',
  'matrix.org',
  'matrix.to',
  'oldschoolessentials.necroticgnome.com',
  'opend6project.org',
  'prosemirror.net',
  'www.faterpg.com',
  'www.w3.org',
  // Toast UI's usage beacon. markdown-editor.js passes usageStatistics: false.
  'www.google-analytics.com',
]);

function shippedFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'docs' ? [] : shippedFiles(path);
    return SCANNED.test(name) ? [path] : [];
  });
}

function originsIn(text) {
  return [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)]
    .map((m) => m[1].toLowerCase())
    .filter((host) => host.includes('.'));
}

describe('static build - no third-party requests', () => {
  beforeAll(() => {
    if (!existsSync(DIST)) {
      throw new Error('dist/ missing - run `npm run build` first.');
    }
  });

  it('names no origin outside the known list', () => {
    const unknown = shippedFiles(DIST).flatMap((path) =>
      originsIn(readFileSync(path, 'utf8'))
        .filter((origin) => !KNOWN_ORIGINS.has(origin))
        .map((origin) => `${relative(DIST, path)}: ${origin}`));
    expect([...new Set(unknown)]).toEqual([]);
  });

  it('ships no remote logger endpoint', () => {
    const withLogEndpoint = shippedFiles(DIST)
      .filter((path) => path.endsWith('.js'))
      .filter((path) => /\/log[`'"]/.test(readFileSync(path, 'utf8')))
      .map((path) => relative(DIST, path));
    expect(withLogEndpoint).toEqual([]);
  });
});
