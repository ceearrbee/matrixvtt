import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Every non-test file under `dir` whose name matches `pattern`. */
export function listSourceFiles(dir, pattern, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== '__tests__' && name !== 'node_modules') listSourceFiles(full, pattern, out);
    } else if (pattern.test(name) && !/\.test\.jsx?$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}
