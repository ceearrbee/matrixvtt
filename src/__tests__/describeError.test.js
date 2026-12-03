// Error toasts name the failed action and give a plain reason, never a raw message.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { describeError, VTTError, ErrorType } from '../utils/errorHandling.js';

describe('describeError', () => {
  it('names the action and keeps raw internals out', () => {
    expectConsoleError("[describeError] Could not save the map TypeError: Cannot read properties of undefined (reading 'id')");
    const msg = describeError('Could not save the map', new TypeError("Cannot read properties of undefined (reading 'id')"));
    expect(msg).toBe('Could not save the map. Try again.');
  });

  it('explains rate limits and network failures', () => {
    expectConsoleError('[describeError] Could not react {"errcode":"M_LIMIT_EXCEEDED"}');
    expectConsoleError('[describeError] Could not react TypeError: Failed to fetch');
    expect(describeError('Could not react', { errcode: 'M_LIMIT_EXCEEDED' })).toMatch(/^Could not react\. Server rate limit/);
    expect(describeError('Could not react', new TypeError('Failed to fetch'))).toMatch(/Check your connection/);
  });

  it('says a broken file is damaged', () => {
    expectConsoleError('[describeError] Import failed SyntaxError: Unexpected token }');
    expect(describeError('Import failed', new SyntaxError('Unexpected token } in JSON at position 4')))
      .toBe('Import failed. The file is damaged or is not a MatrixVTT file.');
  });

  it('passes through messages the app wrote itself', () => {
    expectConsoleError('[describeError] Import failed VTTError: The file has no maps.');
    expect(describeError('Import failed', new VTTError(ErrorType.VALIDATION, 'The file has no maps.')))
      .toBe('Import failed. The file has no maps.');
  });

  it.each([
    'src/ui/MapsPanel.jsx', 'src/ui/io-wiring.js', 'src/ui/ruleset-io.js', 'src/ui/markdown-io.js',
    'src/ui/LogPanel.jsx', 'src/ui/ThreadView.jsx', 'src/ui/FloatingDoc.jsx', 'src/ui/scene-mode.js',
    'src/ui/setup/save-flow.js',
  ])('%s does not toast a raw error message', (file) => {
    const src = readFileSync(file, 'utf8');
    expect(src).not.toMatch(/_toast\??\.?\([^\n]*\b(err|e|error)\.message/);
  });
});
