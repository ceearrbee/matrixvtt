// Groups also capture each matched module's dependencies, and the first
// match wins. p-retry is shared by matrix-js-sdk and our own retry helper,
// so it must be claimed before matrix-sdk or every importer pulls the SDK.
export const MANUAL_CHUNKS = [
  ['p-retry', ['p-retry', 'is-network-error']],
  ['matrix-widget', ['@matrix-widget-toolkit/api', 'matrix-widget-api']],
  ['matrix-sdk', ['matrix-js-sdk', 'matrix-events-sdk', 'oidc-client-ts', 'sdp-transform', 'loglevel', 'jwt-decode', 'base-x', 'bs58', 'unhomoglyph', '@babel/runtime']],
  ['yjs-runtime', ['yjs', 'lib0', 'y-protocols']],
  ['rxjs', ['rxjs']],
  ['konva', ['konva']],
  ['preact', ['preact', '@preact/signals', 'preact/hooks', 'preact/compat']],
  ['sonner', ['sonner']],
  ['marked', ['marked']],
  ['fuse', ['fuse.js']],
  ['driver', ['driver.js']],
  ['dnd-kit', ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities']],
  ['tinykeys', ['tinykeys']],
  ['focus-trap', ['focus-trap']],
  ['valibot', ['valibot']],
  ['dompurify', ['dompurify']],
  ['idb-keyval', ['idb-keyval']],
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Vite's dynamic-import preload helper is shared by every lazy chunk; left
// unclaimed it lands in the first group whose modules use it (matrix-sdk).
export const CHUNK_GROUPS = [
  { name: 'vite-preload', test: /vite\/preload-helper/ },
  // Ruleset JSON changes on its own schedule; inlined, every text edit
  // re-downloads the whole app chunk.
  { name: 'rulesets', test: /\/src\/content\/rulesets\/[^/]+\.json$/ },
  ...MANUAL_CHUNKS.map(([name, packages]) => ({
    name,
    test: new RegExp(packages.map((p) => `/node_modules/${escapeRe(p)}/`).join('|')),
  })),
];
