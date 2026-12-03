/**
 * Vitest setup: fail tests on unexpected console.error / console.warn.
 *
 * console.error fails the test unless the test allowed it with
 * `expectConsoleError(/pattern/)`. That includes `[Channel]` output from
 * `src/utils/logger.js`: a logger.error in a test is either the behaviour
 * under test, and then the test says so, or a bug.
 *
 * console.warn is CHANNEL-AWARE: `[Channel] message` warnings from the
 * logger are expected degradation signals and pass by default. Raw
 * warnings (framework warnings, unprefixed console.warn) fail unless
 * allowed with `expectConsoleWarning(/pattern/)`.
 *
 * An allowance matches by regex or substring and covers every matching
 * message, but it must match at least once: an allowance the test never
 * uses fails it, so stale allowances cannot pile up.
 *
 * Escape hatch: `VTT_ALLOW_CONSOLE=1` disables the gate entirely
 * (useful while triaging a noisy spec).
 */

import { afterEach, beforeEach, vi } from 'vitest';

const DISABLED = process.env.VTT_ALLOW_CONSOLE === '1';

const LOGGER_CHANNEL = /^\[[A-Za-z][\w]*\]\s/;
const KONVA_WARNING = /^Konva warning:\s/;

let allowed = { error: [], warn: [] };
let unexpected = [];

function format(args) {
  return args.map((a) => {
    if (typeof a === 'string') return a;
    if (a instanceof Error) return `${a.name}: ${a.message}`;
    try { return JSON.stringify(a); } catch { return String(a); }
  }).join(' ');
}

function matches(message, pattern) {
  if (pattern instanceof RegExp) return pattern.test(message);
  if (typeof pattern === 'string') return message.includes(pattern);
  return false;
}

function passesWithoutAllowance(kind, message) {
  if (KONVA_WARNING.test(message)) return true;
  return kind === 'warn' && LOGGER_CHANNEL.test(message);
}

function consumeAllowance(kind, message) {
  const candidates = allowed[kind].filter((entry) => matches(message, entry.pattern));
  if (candidates.length === 0) return false;
  const fresh = candidates.find((entry) => !entry.used) ?? candidates[0];
  fresh.used = true;
  return true;
}

globalThis.expectConsoleError = (pattern) => {
  allowed.error.push({ pattern, used: false });
};
globalThis.expectConsoleWarning = (pattern) => {
  allowed.warn.push({ pattern, used: false });
};

function capture(kind, args) {
  const message = format(args);
  if (consumeAllowance(kind, message)) return;
  if (passesWithoutAllowance(kind, message)) return;
  unexpected.push(`console.${kind}: ${message}`);
}

function unusedAllowances() {
  return [
    ...allowed.error.filter((e) => !e.used).map((e) => `expectConsoleError(${String(e.pattern)})`),
    ...allowed.warn.filter((e) => !e.used).map((e) => `expectConsoleWarning(${String(e.pattern)})`),
  ];
}

beforeEach(() => {
  if (DISABLED) return;
  allowed = { error: [], warn: [] };
  unexpected = [];
  vi.spyOn(console, 'error').mockImplementation((...args) => capture('error', args));
  vi.spyOn(console, 'warn').mockImplementation((...args) => capture('warn', args));
});

afterEach((ctx) => {
  if (DISABLED) return;
  // Don't fail tests that were already failing for other reasons -
  // the original failure is more informative.
  const alreadyFailed = ctx?.task?.result?.state === 'fail';
  vi.restoreAllMocks();
  const captured = unexpected;
  const unused = unusedAllowances();
  unexpected = [];
  allowed = { error: [], warn: [] };
  if (alreadyFailed) return;
  const problems = [];
  if (captured.length > 0) {
    problems.push(
      `Test emitted ${captured.length} unexpected console call(s):\n` +
      captured.map((m, i) => `  [${i + 1}] ${m}`).join('\n') +
      '\n(Allow with expectConsoleError(/pattern/) if intentional, ' +
      'or set VTT_ALLOW_CONSOLE=1 while triaging.)',
    );
  }
  if (unused.length > 0) {
    problems.push(`Console allowance(s) never matched:\n  ${unused.join('\n  ')}`);
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
});
