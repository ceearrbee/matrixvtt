/**
 * Layout rules that keep game-log chrome from covering other controls:
 * the turn banner sits below the combat strip, the spotlight leaves room
 * for the log controls, and none of it uses raw px where a token exists.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const css = fs.readFileSync(path.join(process.cwd(), 'src/styles.css'), 'utf8');

function ruleBody(selector) {
  const start = css.indexOf(`\n${selector} {`);
  expect(start, `${selector} rule exists`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start));
}

describe('turn banner position', () => {
  it('takes its offset from the combat strip height, not a literal', () => {
    const body = ruleBody('.map-turn-banner');
    expect(body).toMatch(/top:\s*calc\(var\(--combat-strip-height\)/);
    expect(body).not.toMatch(/top:\s*\d+px/);
  });

  it('shares that height with the strip, so one edit moves both', () => {
    expect(css).toMatch(/--combat-strip-height:\s*52px/);
    expect(ruleBody('.combat-init-strip')).toContain('min-height: var(--combat-strip-height)');
  });
});

describe('map hint position during combat', () => {
  it('sits below the combat strip using its height token', () => {
    const body = ruleBody('.almanac-map:has(.combat-init-strip) .map-hint');
    expect(body).toMatch(/top:\s*calc\(var\(--combat-strip-height\)/);
    expect(body).not.toMatch(/top:\s*\d+px/);
  });
});

describe('log spotlight clears the log controls', () => {
  it('reserves right padding for the controls trigger', () => {
    expect(ruleBody('.log-spotlight')).toMatch(/padding-right:\s*calc\(var\(--log-controls-size\)/);
  });

  it('sizes the controls trigger from the same token', () => {
    const body = ruleBody('.log-controls__trigger');
    expect(body).toContain('width: var(--log-controls-size)');
    expect(body).toContain('height: var(--log-controls-size)');
  });
});

describe('result card icon', () => {
  it('uses the type scale', () => {
    expect(css).toContain('.log-result-card .log-icon { font-size: var(--font-size-sm);');
  });
});

describe('folded log strip count', () => {
  it('sits at the right end in text, with tokens only', () => {
    const body = ruleBody('.log-strip__count');
    expect(body).toContain('margin-left: auto');
    expect(body).toContain('var(--color-text-primary)');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
