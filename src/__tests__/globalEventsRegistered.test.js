import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { VTT_EVENTS } from '../utils/constants.js';
import { listSourceFiles } from './helpers/source-files.js';

const ROOT = resolve(import.meta.dirname, '../..');

const sources = (dir) => listSourceFiles(dir, /\.jsx?$/);

const RAW_EVENT_NAME = /\b(new CustomEvent|addEventListener|removeEventListener)\(\s*['"`]((?:vtt|matrix):[\w:-]+)/g;

describe('global events go through VTT_EVENTS', () => {
  it('no source dispatches or listens on a raw vtt:/matrix: event name', () => {
    const raw = [];
    for (const file of sources(join(ROOT, 'src'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(RAW_EVENT_NAME)) {
        raw.push(`${relative(ROOT, file)}: ${m[1]}('${m[2]}')`);
      }
    }
    expect(raw).toEqual([]);
  });

  it('every VTT_EVENTS name is unique', () => {
    const names = Object.values(VTT_EVENTS);
    expect(new Set(names).size).toBe(names.length);
  });
});
