/**
 * Every dbt--* / btn-* class referenced by a UI component must exist in
 * a stylesheet. Three phantom classes shipped unstyled: btn-danger (the
 * dirty-guard Discard button looked identical to Keep editing),
 * dbt--warning (the degraded sync chip rendered unstyled), and
 * dbt--ghost (9 call sites lost their intended low-emphasis look).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { listSourceFiles } from './helpers/source-files.js';

const ROOT = process.cwd();

const walk = (dir) => listSourceFiles(dir, /\.jsx?$/);

describe('button class conformance', () => {
  it('every referenced dbt--*/btn-* class is defined in a stylesheet', () => {
    const css = [
      fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'src/themes/chat-shell.css'), 'utf8'),
    ].join('\n');

    const referenced = new Set();
    for (const file of walk(path.join(ROOT, 'src'))) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/(?<![\w-])(dbt--[a-z][a-z-]*|btn-[a-z][a-z-]*)\b/g)) {
        referenced.add(m[1]);
      }
    }
    expect(referenced.size).toBeGreaterThan(0);

    const definedIn = (cls) => new RegExp(`\\.${cls}(?![\\w-])`).test(css);
    const undefinedClasses = [...referenced].filter((cls) => !definedIn(cls));
    expect(undefinedClasses).toEqual([]);
  });
});
