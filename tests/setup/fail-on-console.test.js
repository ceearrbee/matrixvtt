/**
 * Self-test for the console gate. The gate throws from afterEach, so the
 * failure-path specs use `it.fails`: they pass only when the gate fails them.
 */
import { describe, it, expect } from 'vitest';

describe('console gate', () => {
  it('lets logger.warn-style channel output through', () => {
    console.warn('[Yjs] state drift recovered');
    expect(true).toBe(true);
  });

  it('lets Konva warnings through', () => {
    console.warn('Konva warning: stage has too many layers');
    expect(true).toBe(true);
  });

  it('expectConsoleError allows a specific logger.error message for this test', () => {
    expectConsoleError(/\[MatrixClient\] sync failed/);
    console.error('[MatrixClient] sync failed');
    expect(true).toBe(true);
  });

  it('one allowance covers repeats of the same message', () => {
    expectConsoleError('Failed to save');
    console.error('[ErrorNotification] [state_write] Failed to save');
    console.error('[ErrorNotification] [state_write] Failed to save');
    expect(true).toBe(true);
  });

  it('expectConsoleWarning works the same way', () => {
    expectConsoleWarning('exact substring');
    console.warn('something exact substring something');
    expect(true).toBe(true);
  });

  it.fails('fails a test that logs a channel-prefixed console.error it did not expect', () => {
    console.error('[MatrixClient] sync failed');
  });

  it.fails('fails a test that logs a raw console.warn it did not expect', () => {
    console.warn('something unexpected');
  });

  it.fails('fails a test whose expectConsoleError never matches', () => {
    expectConsoleError(/never logged/);
  });

  it.fails('fails a test whose expectConsoleWarning never matches', () => {
    expectConsoleWarning(/never logged/);
  });
});
