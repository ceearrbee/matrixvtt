import { createHash } from 'node:crypto';

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const INLINE_HANDLER = /\son[a-z]+="([^"]*)"/gi;
const CSP_META = /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]+)(")/i;

function sha256(text) {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

function hashesOf(html, pattern) {
  return [...html.matchAll(pattern)].map((m) => sha256(m[1]));
}

function rewriteScriptSrc(policy, scriptHashes, handlerHashes) {
  return policy.split(';').map((directive) => {
    const parts = directive.trim().split(/\s+/);
    if (parts[0] !== 'script-src') return directive;
    const kept = parts.filter((p) => p !== "'unsafe-inline'");
    const extra = handlerHashes.length > 0 ? ["'unsafe-hashes'", ...handlerHashes] : [];
    return ` ${[...kept, ...scriptHashes, ...extra].join(' ')}`;
  }).join(';').trim();
}

export function hashInlineScriptsIntoCsp(html) {
  const scriptHashes = hashesOf(html, INLINE_SCRIPT);
  const handlerHashes = hashesOf(html, INLINE_HANDLER);
  return html.replace(CSP_META, (_, open, policy, close) =>
    open + rewriteScriptSrc(policy, scriptHashes, handlerHashes) + close);
}

export function cspHashPlugin() {
  return {
    name: 'matrixvtt-csp-hashes',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: hashInlineScriptsIntoCsp,
    },
  };
}
