/**
 * Every value written to an HTML sink must be provably safe.
 *
 * Sinks: `innerHTML` / `outerHTML` (assignment, `+=`, computed key, or an
 * object property such as `Object.assign(el, { innerHTML })`),
 * `dangerouslySetInnerHTML.__html`, `insertAdjacentHTML`, `document.write`,
 * `document.writeln` and `DOMParser#parseFromString`.
 *
 * A value is safe when it is built only from:
 *  - literals;
 *  - template literals and `+` concatenations whose parts are all safe;
 *  - conditionals whose branches are safe (`cond && safe` needs only the
 *    right side);
 *  - calls to a named HTML producer: `renderMarkdown`, `esc`, `escapeHtml`,
 *    `escapeHtmlAttribute`, `String`, `Number`,
 *    `DOMPurify.sanitize`;
 *  - a `const` whose initializer is safe by these rules.
 *
 * Anything else (a parameter, a property read, a helper that returns HTML)
 * is reported. When the value is audited and safe, say why in an
 * `eslint-disable-next-line vtt/no-raw-html-interpolation -- <reason>`.
 */

const SAFE_CALLEES = new Set([
  'renderMarkdown',
  'esc',
  'escapeHtml',
  'escapeHtmlAttribute',
  'String',
  'Number',
]);

const HTML_PROPERTIES = new Set(['innerHTML', 'outerHTML', '__html']);
const MAX_CONST_DEPTH = 4;

function propertyName(node) {
  if (!node) return null;
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  return null;
}

function memberName(member) {
  if (member?.type !== 'MemberExpression') return null;
  if (!member.computed) return propertyName(member.property);
  return member.property?.type === 'Literal' ? propertyName(member.property) : null;
}

function isSafeCall(node) {
  const callee = node.callee;
  if (callee?.type === 'Identifier') return SAFE_CALLEES.has(callee.name);
  return callee?.type === 'MemberExpression'
    && callee.object?.type === 'Identifier'
    && callee.object.name === 'DOMPurify'
    && memberName(callee) === 'sanitize';
}

function constInitializer(identifier, scope) {
  let current = scope;
  while (current) {
    const variable = current.set.get(identifier.name);
    if (variable) {
      if (variable.defs.length !== 1) return null;
      const def = variable.defs[0];
      if (def.type !== 'Variable' || def.parent?.kind !== 'const') return null;
      if (def.node.id?.type !== 'Identifier') return null;
      return def.node.init ?? null;
    }
    current = current.upper;
  }
  return null;
}

function isSafe(node, scope, depth = 0) {
  if (!node) return true;
  switch (node.type) {
    case 'Literal':
      return true;
    case 'TemplateLiteral':
      return node.expressions.every((expr) => isSafe(expr, scope, depth));
    case 'BinaryExpression':
      return node.operator === '+' && isSafe(node.left, scope, depth) && isSafe(node.right, scope, depth);
    case 'ConditionalExpression':
      return isSafe(node.consequent, scope, depth) && isSafe(node.alternate, scope, depth);
    case 'LogicalExpression':
      if (node.operator === '&&') return isSafe(node.right, scope, depth);
      return isSafe(node.left, scope, depth) && isSafe(node.right, scope, depth);
    case 'CallExpression':
      return isSafeCall(node);
    case 'Identifier': {
      if (depth >= MAX_CONST_DEPTH) return false;
      const init = constInitializer(node, scope);
      return init !== null && isSafe(init, scope, depth + 1);
    }
    default:
      return false;
  }
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Every value written to an HTML sink (innerHTML, outerHTML, __html, insertAdjacentHTML, ' +
        'document.write, parseFromString) must come from literals or a named HTML producer.',
    },
    schema: [],
    messages: {
      rawInterpolation:
        'Value written to {{sink}} is not provably safe HTML. Build it from literals and ' +
        '{{safeList}}, render text through Preact children, or audit it and disable this line ' +
        'with a reason.',
    },
  },
  create(context) {
    const safeList = '`' + Array.from(SAFE_CALLEES).join('`, `') + '`, `DOMPurify.sanitize`';

    function check(valueNode, sink, reportNode) {
      const scope = context.sourceCode.getScope(reportNode);
      if (isSafe(valueNode, scope)) return;
      context.report({ node: reportNode, messageId: 'rawInterpolation', data: { sink, safeList } });
    }

    return {
      AssignmentExpression(node) {
        if (node.operator !== '=' && node.operator !== '+=') return;
        const name = memberName(node.left);
        if (name !== 'innerHTML' && name !== 'outerHTML') return;
        check(node.right, '`.' + name + '`', node);
      },
      Property(node) {
        const name = propertyName(node.key);
        if (!HTML_PROPERTIES.has(name)) return;
        if (node.parent?.type !== 'ObjectExpression') return;
        check(node.value, '`' + name + '`', node);
      },
      CallExpression(node) {
        const name = memberName(node.callee);
        if (name === 'insertAdjacentHTML') {
          check(node.arguments[1], '`insertAdjacentHTML`', node);
        } else if (name === 'parseFromString') {
          check(node.arguments[0], '`parseFromString`', node);
        } else if ((name === 'write' || name === 'writeln')
          && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document') {
          for (const arg of node.arguments) check(arg, '`document.' + name + '`', node);
        }
      },
    };
  },
};
