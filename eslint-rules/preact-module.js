/**
 * The reactivity rules apply to `.jsx` files and to any `.js` module that
 * renders with Preact (imports `preact` or a `preact/*` entry).
 */
export function rendersWithPreact(context) {
  if ((context.filename ?? '').endsWith('.jsx')) return true;
  return context.sourceCode.ast.body.some((node) => node.type === 'ImportDeclaration'
    && typeof node.source.value === 'string'
    && (node.source.value === 'preact' || node.source.value.startsWith('preact/')));
}
