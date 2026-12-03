/**
 * Forbid bare-string form-schema entries for bool-leaning field
 * names. Without `type: 'bool'`, FormReader reads `field.value`
 * (a string) for a checkbox, and Valibot rejects the resulting
 * boolean field.
 */

const FN_NAME_RE = /(FormSchema|^_get.*Schema$)/;
const BOOL_KEY_RE =
  /^(equipped|attuned|proficient|locked|checked|concentration|ritual|is_|has_|show_|hide_|enable_|disable_|sync_|send_|live_|visible|hidden|active)/;

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Form-schema entries for boolean fields must declare type: bool' },
    schema: [],
    messages: {
      mustDeclareBool:
        "Form-schema entry '{{key}}' looks like a boolean field - declare it as " +
        "{ id: '...', type: 'bool' } so FormReader reads checkbox.checked.",
    },
  },
  create(context) {
    function check(fnName, returnedObject) {
      if (!fnName || !FN_NAME_RE.test(fnName)) return;
      if (!returnedObject || returnedObject.type !== 'ObjectExpression') return;
      for (const prop of returnedObject.properties) {
        if (prop.type !== 'Property' || prop.computed) continue;
        const key =
          prop.key.type === 'Identifier'
            ? prop.key.name
            : prop.key.type === 'Literal'
              ? String(prop.key.value)
              : null;
        if (!key || !BOOL_KEY_RE.test(key)) continue;
        if (prop.value.type === 'ObjectExpression') {
          const hasBoolType = prop.value.properties.some(
            (p) =>
              p.type === 'Property' &&
              p.key.type === 'Identifier' &&
              p.key.name === 'type' &&
              p.value.type === 'Literal' &&
              p.value.value === 'bool',
          );
          if (hasBoolType) continue;
        }
        context.report({ node: prop, messageId: 'mustDeclareBool', data: { key } });
      }
    }

    function constObject(identifier) {
      const scope = context.sourceCode.getScope(identifier);
      for (let sc = scope; sc; sc = sc.upper) {
        const variable = sc.set.get(identifier.name);
        if (!variable) continue;
        const def = variable.defs[0];
        if (variable.defs.length !== 1 || def.type !== 'Variable' || def.parent?.kind !== 'const') return null;
        return def.node.init?.type === 'ObjectExpression' ? def.node.init : null;
      }
      return null;
    }

    function returnedObject(argument) {
      if (argument?.type === 'ObjectExpression') return argument;
      if (argument?.type === 'Identifier') return constObject(argument);
      return null;
    }

    const schemaFunctions = [];

    function enter(name, node) {
      schemaFunctions.push({ name, node });
      if (node.body?.type === 'ObjectExpression') check(name, node.body);
    }

    function exit(node) {
      if (schemaFunctions.at(-1)?.node === node) schemaFunctions.pop();
    }

    function nameOf(node) {
      if (node.type === 'FunctionDeclaration') return node.id?.name;
      if (node.parent?.type === 'VariableDeclarator') return node.parent.id?.name;
      if (node.parent?.type === 'MethodDefinition' || node.parent?.type === 'Property') {
        const key = node.parent.key;
        return key?.type === 'Identifier' ? key.name : null;
      }
      return null;
    }

    const onFunction = (node) => enter(nameOf(node), node);

    return {
      FunctionDeclaration: onFunction,
      FunctionExpression: onFunction,
      ArrowFunctionExpression: onFunction,
      'FunctionDeclaration:exit': exit,
      'FunctionExpression:exit': exit,
      'ArrowFunctionExpression:exit': exit,
      ReturnStatement(node) {
        const current = schemaFunctions.at(-1);
        if (!current) return;
        check(current.name, returnedObject(node.argument));
      },
    };
  },
};
