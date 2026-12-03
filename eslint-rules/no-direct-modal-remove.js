/**
 * Removing a modal element directly bypasses the cleanup that
 * `ModalFactory.close(id)` runs: the capture-phase Escape listener stays
 * bound, the body-scroll lock never decrements and focus is not restored.
 *
 * A modal lookup is `document.getElementById(id)` or
 * `document.querySelector(selector)` whose literal or template text
 * contains "modal", or a `const` initialised from one. The rule reports
 * `.remove()`, `removeChild(lookup)` and `outerHTML = ''` on a lookup.
 *
 * `src/ui/modal-host.js` is the factory itself and is exempt. Orphan
 * cleanup before mounting a fresh modal may opt out with an
 * `eslint-disable-next-line vtt/no-direct-modal-remove -- <reason>`.
 */

const MODAL_RE = /modal/i;
const LOOKUPS = new Set(['getElementById', 'querySelector']);

function staticText(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral') return node.quasis.map((q) => q.value.cooked).join('');
  return null;
}

function directLookupText(node) {
  if (node?.type === 'ChainExpression') return directLookupText(node.expression);
  if (node?.type !== 'CallExpression') return null;
  const callee = node.callee;
  if (callee?.type !== 'MemberExpression') return null;
  if (callee.object?.type !== 'Identifier' || callee.object.name !== 'document') return null;
  if (callee.property?.type !== 'Identifier' || !LOOKUPS.has(callee.property.name)) return null;
  const text = staticText(node.arguments?.[0]);
  return text !== null && MODAL_RE.test(text) ? text : null;
}

function constInit(identifier, scope) {
  for (let s = scope; s; s = s.upper) {
    const variable = s.set.get(identifier.name);
    if (!variable) continue;
    const def = variable.defs[0];
    if (variable.defs.length !== 1 || def.type !== 'Variable' || def.parent?.kind !== 'const') return null;
    return def.node.init ?? null;
  }
  return null;
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Forbid removing modal elements directly; use `ModalFactory.close(id)` so cleanup runs.',
    },
    schema: [],
    messages: {
      directRemove:
        "Removing the modal '{{id}}' directly bypasses the modal cleanup (body-scroll lock, Escape " +
        "listener, focus restore). Use `ModalFactory.close(id)` instead, or add an eslint-disable " +
        'comment with the reason for an orphan cleanup before mount.',
    },
  },
  create(context) {
    const filename = context.filename ?? '';
    if (filename.endsWith('/src/ui/modal-host.js')) return {};

    function modalText(node, scope) {
      const direct = directLookupText(node);
      if (direct !== null) return direct;
      if (node?.type === 'Identifier') return directLookupText(constInit(node, scope));
      return null;
    }

    function report(node, id) {
      context.report({ node, messageId: 'directRemove', data: { id } });
    }

    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee?.type !== 'MemberExpression' || callee.property?.type !== 'Identifier') return;
        const scope = context.sourceCode.getScope(node);
        if (callee.property.name === 'remove') {
          const id = modalText(callee.object, scope);
          if (id !== null) report(node, id);
        } else if (callee.property.name === 'removeChild') {
          const id = modalText(node.arguments?.[0], scope);
          if (id !== null) report(node, id);
        }
      },
      AssignmentExpression(node) {
        const left = node.left;
        if (left?.type !== 'MemberExpression' || left.property?.type !== 'Identifier') return;
        if (left.property.name !== 'outerHTML') return;
        const id = modalText(left.object, context.sourceCode.getScope(node));
        if (id !== null) report(node, id);
      },
    };
  },
};
