/**
 * In `src/state/stateManager-yjs-bridges.js`, flag direct
 * `<receiver>.<field> = <value>` writes (including computed keys and
 * `Object.assign`) for fields that have a matching
 * `apply<Field>` normalizer in `src/state/syncer-apply.js`.
 *
 * Background: the settings bridge once wrote `sm.settings = val` raw,
 * which left `systemConfig` undefined because `updateSettings` strips
 * it on write (preset is re-resolved at read time). Every
 * config-driven character-sheet section silently rendered nothing.
 * Routing through `applySettings(sm, val)` is the canonical fix.
 *
 * Currently enforced fields:
 *   - settings  → must go through applySettings(sm, ...)
 *
 * (Other apply* exports - applyMap, applyFog, applyDrawing - take
 * non-drop-in signatures, so they're not enforced as auto-routes
 * yet. Add them here when they have singleton-friendly wrappers.)
 */

const ENFORCED = {
  settings: 'applySettings',
};

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'In stateManager-yjs-bridges.js, sm.<field> singleton assignments must route through the corresponding apply<Field> normalizer.',
    },
    schema: [],
    messages: {
      directBridgeAssign:
        "Direct `sm.{{field}} = …` in a Yjs bridge bypasses normalization. " +
        "Route through `{{helper}}(sm, val)` from `src/state/syncer-apply.js`.",
    },
  },
  create(context) {
    const filename = context.filename || context.getFilename?.() || '';
    if (!filename.endsWith('stateManager-yjs-bridges.js')) return {};

    function fieldName(member) {
      if (member?.type !== 'MemberExpression') return null;
      if (!member.computed && member.property?.type === 'Identifier') return member.property.name;
      if (member.computed && member.property?.type === 'Literal') return String(member.property.value);
      return null;
    }

    function routedThroughHelper(value, helper) {
      return value?.type === 'CallExpression'
        && value.callee?.type === 'Identifier'
        && value.callee.name === helper;
    }

    function checkWrite(node, field, value) {
      const helper = ENFORCED[field];
      if (!helper || routedThroughHelper(value, helper)) return;
      context.report({ node, messageId: 'directBridgeAssign', data: { field, helper } });
    }

    return {
      AssignmentExpression(node) {
        if (node.operator !== '=') return;
        checkWrite(node, fieldName(node.left), node.right);
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee?.type !== 'MemberExpression') return;
        if (callee.object?.type !== 'Identifier' || callee.object.name !== 'Object') return;
        if (fieldName(callee) !== 'assign') return;
        for (const source of node.arguments.slice(1)) {
          if (source.type !== 'ObjectExpression') continue;
          for (const prop of source.properties) {
            if (prop.type !== 'Property') continue;
            const key = prop.key.type === 'Identifier' ? prop.key.name : String(prop.key.value);
            checkWrite(prop, key, prop.value);
          }
        }
      },
    };
  },
};
