/** The contract of a set: what the table is made of, in day and in dark. A second set fills the same names. */
import { describe, it, expect } from 'vitest';
import { globSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { FILM } from '../ui/table/shelf-film.js';
import { SETS, shared, highContrast } from './helpers/table-set.js';

const prefix = (start, names, end = '') => names.split(' ').map((name) => `--table-${start}${name}${end}`);

const PICTURES = [
  ...prefix('', 'surface card card-up control control-down main main-down marker marker-used tab-front tab-back', '-image'),
  ...prefix('', 'tools tools-hover tools-down notebook notebook-wide token map-board', '-image'),
  ...prefix('open-', 'maps notes guide people cards sheet'),
  ...prefix('shelf-', 'maps people notes tools sheet guide cards'),
  ...prefix('shelf-', 'maps people notes tools sheet guide cards', '-shadow'),
  ...prefix('thing-', 'maps cards people notes tools sheet guide journal'),
  ...prefix('view-', 'table dice'),
];
const INKS = prefix('', [
  'ink ink-2 value disabled danger on-surface on-shelf on-cloth on-main on-bar',
  'main main-edge strip strip-foe strip-now bar label chip portrait',
  'rule line field hover focus backdrop phone-bar ink-blend edge flat',
].join(' '));
/** One light's share: a desk loads about 1.1 MB of it, a phone only the small pictures. */
const LIMIT_KB = 1400;

const fileOf = (value) => value.match(/^url\("(\/table\/[\w/-]+\.webp)"\)$/)?.[1];
const filesOf = (light) => Object.values(light).map(fileOf).filter(Boolean);

describe.each(SETS)('the set $name', ({ name, day, dark, darkOnly, autoDark }) => {
  describe.each([['day', day], ['dark', dark]])('in %s', (light, block) => {
    it('fills every name of the contract', () => {
      expect([...PICTURES, ...INKS].filter((n) => !(n in block))).toEqual([]);
      expect(PICTURES.filter((n) => !fileOf(block[n]))).toEqual([]);
    });

    it('uses every picture in its folder, and no other', () => {
      const folder = readdirSync(`public/table/${name}/${light}`).map((f) => `/table/${name}/${light}/${f}`);
      expect([...new Set(filesOf(block))].sort()).toEqual(folder.sort());
    });

    it(`weighs at most ${LIMIT_KB} kB`, () => {
      const bytes = filesOf(block).reduce((sum, f) => sum + statSync(`public${f}`).size, 0);
      expect(bytes).toBeLessThanOrEqual(LIMIT_KB * 1024);
    });
  });

  it('tells where the words lie, once or in every frame of the film', () => {
    const places = JSON.parse(readFileSync(`src/ui/table/sets/${name}.json`, 'utf8'));
    const words = Object.fromEntries(Object.entries(places).map(([thing, frames]) => [thing, Object.keys(frames[0])]));
    expect(words).toEqual({ maps: ['campaign', 'scene'], notes: ['note'], sheet: ['name', 'class', 'value1', 'value2', 'value3'], guide: ['icon', 'ruleset'] });
    for (const frames of Object.values(places)) {
      expect([1, FILM.FRAMES]).toContain(frames.length);
      for (const place of frames.flatMap((f) => Object.values(f))) expect(place).toHaveLength(6);
    }
  });

  it('names nothing in dark that day leaves out', () => {
    expect(Object.keys(darkOnly).filter((n) => !(n in day))).toEqual([]);
  });

  it('gives the auto theme on a dark system the same values as the dark theme', () => {
    expect(autoDark).toEqual(darkOnly);
  });

  it('leaves the shared tokens alone', () => {
    expect(Object.keys(day).filter((n) => n in shared)).toEqual([]);
  });
});

describe('High Contrast', () => {
  it('has its own value for every ink, so no set shows through', () => {
    expect(INKS.filter((n) => !(n in highContrast))).toEqual([]);
  });

  it('has no picture behind words or on the map', () => {
    const parts = 'surface card card-up control control-down main main-down marker marker-used tab-front tab-back notebook notebook-wide tools tools-hover tools-down token map-board';
    for (const name of [...prefix('', parts, '-image'), '--table-open-sheet', '--table-open-guide']) expect(highContrast[name], name).toBe('none');
  });
});

describe('the code of the Table look', () => {
  const files = globSync('src/ui/table/**/*.{css,js,jsx}').filter((path) => !path.includes('/sets/'));

  it.each(files)('%s does not name the material of a set', (path) => {
    expect(readFileSync(path, 'utf8').replace(/^import .*'\.\/sets\/.*$/m, '').match(/\b(wood|wooden|plastic|walnut|charcoal)\b/gi) ?? []).toEqual([]);
  });
});

it('the licence file names the source of every texture and model', () => {
  const licence = readFileSync('public/table/LICENSE.txt', 'utf8');
  for (const id of ['Wood049', 'Wood092', 'Fabric030', 'Paper001', 'Paper002', 'Plastic010', 'Cardboard004']) expect(licence).toContain(`ambientcg.com/view?id=${id}`);
  for (const id of ['clipboard', 'office_notepads', 'stationery_supplies', 'lythwood_lounge']) expect(licence).toContain(`polyhaven.com/a/${id}`);
});
