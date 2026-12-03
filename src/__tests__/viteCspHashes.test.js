import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { hashInlineScriptsIntoCsp } from '../../vite.csp.js';

function sha(text) {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

const POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'";

function page(body) {
  return `<head><meta http-equiv="Content-Security-Policy" content="${POLICY}"></head><body>${body}</body>`;
}

function policyOf(html) {
  return html.match(/content="([^"]+)"/)[1];
}

describe('hashInlineScriptsIntoCsp', () => {
  it('replaces unsafe-inline in script-src with a hash per inline script', () => {
    const html = page('<script>one()</script><script>\n  two();\n</script>');
    const scriptSrc = policyOf(hashInlineScriptsIntoCsp(html)).split(';')[1];
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).toContain(sha('one()'));
    expect(scriptSrc).toContain(sha('\n  two();\n'));
  });

  it('ignores external scripts', () => {
    const html = page('<script type="module" src="/assets/app.js"></script>');
    const scriptSrc = policyOf(hashInlineScriptsIntoCsp(html)).split(';')[1];
    expect(scriptSrc.trim()).toBe("script-src 'self' 'wasm-unsafe-eval'");
  });

  it('allows inline event handlers only by hash', () => {
    const html = page(`<link rel="stylesheet" href="x.css" media="print" onload="this.media='all'">`);
    const scriptSrc = policyOf(hashInlineScriptsIntoCsp(html)).split(';')[1];
    expect(scriptSrc).toContain("'unsafe-hashes'");
    expect(scriptSrc).toContain(sha("this.media='all'"));
  });

  it('leaves style-src untouched', () => {
    const html = page('<script>one()</script>');
    expect(policyOf(hashInlineScriptsIntoCsp(html))).toContain("style-src 'self' 'unsafe-inline'");
  });
});
