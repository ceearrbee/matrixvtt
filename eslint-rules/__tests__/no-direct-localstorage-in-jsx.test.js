import { RuleTester } from 'eslint';
import rule from '../no-direct-localstorage-in-jsx.js';

const tester = new RuleTester({ languageOptions: { ecmaVersion: 2022, sourceType: 'module' } });

function withJsx({ valid, invalid }) {
  return { valid: valid.map(asJsx), invalid: invalid.map(asJsx) };
}
const asJsx = (c) => (typeof c === 'string' ? { code: c, filename: '/repo/src/ui/Comp.jsx' } : { filename: '/repo/src/ui/Comp.jsx', ...c });

tester.run('no-direct-localstorage-in-jsx', rule, withJsx({
  valid: [
    // Importing the hook exempts the whole file.
    `import { useStorageSubscription } from '../hooks/use-storage.js';
     localStorage.getItem('foo');`,
    // Calls on other objects aren't flagged.
    `sessionStorage.getItem('foo');`,
    `myStore.getItem('foo');`,
    // Property reads (not calls) aren't flagged - let the broader audit handle that shape.
    `const len = localStorage.length;`,
    // Calls inside a nested function (e.g. an event handler) fire on action, not render.
    `function Comp() { const reset = () => { localStorage.clear(); localStorage.setItem('k', '1'); }; return reset; }`,
    `function Comp() { const onClick = () => localStorage.getItem('k'); return null; }`,
  ],
  invalid: [
    {
      code: `const v = localStorage.getItem('key');`,
      errors: [{ messageId: 'directLocalStorage' }],
    },
    {
      // Inside the component body but NOT in a nested function - the bug shape.
      code: `function Comp() { const v = localStorage.getItem('k'); return v; }`,
      errors: [{ messageId: 'directLocalStorage' }],
    },
    {
      code: `localStorage.setItem('k', '1');`,
      errors: [{ messageId: 'directLocalStorage' }],
    },
    {
      code: `localStorage.removeItem('k');`,
      errors: [{ messageId: 'directLocalStorage' }],
    },
    {
      // Default import shape does NOT count as importing the hook.
      code: `import foo from './something.js'; localStorage.getItem('k');`,
      errors: [{ messageId: 'directLocalStorage' }],
    },
  ],
}));

tester.run('no-direct-localstorage-in-jsx in Preact .js modules', rule, {
  valid: [
    // A plain module that does not render with Preact.
    { code: `export const v = localStorage.getItem('k');`, filename: '/repo/src/utils/prefs.js' },
  ],
  invalid: [
    ...[
      `import { h } from 'preact'; export const v = localStorage.getItem('k');`,
      `import { h } from 'preact'; export const v = window.localStorage.getItem('k');`,
      `import { h } from 'preact'; export const v = localStorage['getItem']('k');`,
      `import { useMemo } from 'preact/hooks'; export function C() { const v = useMemo(() => localStorage.getItem('k'), []); return v; }`,
    ].map((code) => ({ code, filename: '/repo/src/ui/comp.js', errors: [{ messageId: 'directLocalStorage' }] })),
  ],
});
