/**
 * Flag direct `localStorage.{getItem,setItem,removeItem}` calls inside
 * `*.jsx` files when the file does NOT import `useStorageSubscription`.
 *
 * Background: a Preact component that reads localStorage during render
 * doesn't subscribe to the cross-tab `storage` event, so a write in
 * another tab doesn't trigger a re-render. The MapShell `HIDE_MAP_HELP`
 * and CombatAutomationPanel `INIT_MODE_KEY` bugs were both this shape.
 *
 * Canonical fix: `useStorageSubscription` from
 * `src/ui/hooks/use-storage.js` - it wires the storage event and exposes
 * a [value, setValue] pair.
 *
 * Allow list: if `useStorageSubscription` is imported in the same file,
 * we assume the file is using the hook as the primary surface and any
 * direct calls are intentional escape hatches.
 */

import { rendersWithPreact } from './preact-module.js';

const STORAGE_METHODS = new Set(['getItem', 'setItem', 'removeItem']);
// A callback handed to one of these runs during render.
const RENDER_TIME_HOOKS = new Set(['useMemo', 'useState', 'useComputed']);
const FN_TYPES = new Set([
  'FunctionExpression',
  'ArrowFunctionExpression',
  'FunctionDeclaration',
]);

// A call is "in render" when it's at module top-level or directly inside
// the component function (one function deep from Program). A call inside
// a nested function (event handler, effect callback, etc.) fires on
// invocation, not render, and is fine.
function isRenderTimeCallback(fn) {
  const call = fn.parent;
  return call?.type === 'CallExpression'
    && call.arguments[0] === fn
    && call.callee?.type === 'Identifier'
    && RENDER_TIME_HOOKS.has(call.callee.name);
}

function isInsideNestedFunction(node) {
  let fnDepth = 0;
  for (let cur = node.parent; cur; cur = cur.parent) {
    if (FN_TYPES.has(cur.type) && !isRenderTimeCallback(cur)) fnDepth += 1;
    if (fnDepth >= 2) return true;
  }
  return false;
}

function isLocalStorage(node) {
  if (node?.type === 'Identifier') return node.name === 'localStorage';
  return node?.type === 'MemberExpression'
    && node.object?.type === 'Identifier'
    && (node.object.name === 'window' || node.object.name === 'globalThis')
    && node.property?.type === 'Identifier'
    && node.property.name === 'localStorage';
}

function methodName(member) {
  if (!member.computed && member.property?.type === 'Identifier') return member.property.name;
  if (member.computed && member.property?.type === 'Literal') return String(member.property.value);
  return null;
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid direct localStorage calls in `.jsx` files; use `useStorageSubscription` so cross-tab writes trigger re-renders.',
    },
    schema: [],
    messages: {
      directLocalStorage:
        "Direct `localStorage.{{method}}()` in a Preact render body bypasses the cross-tab `storage` event. " +
        "Use `useStorageSubscription` from `src/ui/hooks/use-storage.js` instead.",
    },
  },
  create(context) {
    if (!rendersWithPreact(context)) return {};
    let usesHook = false;
    return {
      ImportDeclaration(node) {
        for (const spec of node.specifiers) {
          if (
            spec.type === 'ImportSpecifier'
            && spec.imported?.type === 'Identifier'
            && spec.imported.name === 'useStorageSubscription'
          ) {
            usesHook = true;
          }
        }
      },
      'CallExpression'(node) {
        if (usesHook) return;
        if (isInsideNestedFunction(node)) return;
        const callee = node.callee;
        if (callee?.type !== 'MemberExpression' || !isLocalStorage(callee.object)) return;
        const method = methodName(callee);
        if (!STORAGE_METHODS.has(method)) return;
        context.report({ node, messageId: 'directLocalStorage', data: { method } });
      },
    };
  },
};
