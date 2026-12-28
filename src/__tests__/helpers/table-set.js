/** Reads the CSS of the Table look: the shared tokens, and what a set fills in for day, for dark and for the auto theme on a dark system. */
import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

const SHELL = ':has([data-shell="table"])';

/** Every custom property in the rule whose selector is exactly `selector`. */
function readBlock(css, selector) {
  const at = css.indexOf(`${selector} {`);
  if (at === -1) throw new Error(`no rule for ${selector}`);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
}

const tokensCss = readFileSync('src/ui/table/table-tokens.css', 'utf8');
export const shared = readBlock(tokensCss, `:root${SHELL}`);
export const highContrast = readBlock(tokensCss, `:root[data-theme="high-contrast"]${SHELL}`);

export const SETS = globSync('src/ui/table/sets/*.css').map((path) => {
  const css = readFileSync(path, 'utf8');
  const day = readBlock(css, `:root${SHELL}`);
  const darkOnly = readBlock(css, `:root[data-theme="dark"]${SHELL}`);
  return {
    name: basename(path, '.css'),
    day,
    dark: { ...day, ...darkOnly },
    darkOnly,
    autoDark: readBlock(css, `:root:not([data-theme])${SHELL}`),
  };
});
