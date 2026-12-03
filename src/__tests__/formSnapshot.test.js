/** The form snapshot reads the modal's own fields and skips a mounted rich editor's internals. */
import { describe, it, expect } from 'vitest';
import { readFieldValues } from '../ui/form-snapshot.js';

describe('readFieldValues', () => {
  it('ignores fields inside a mounted visual editor', () => {
    const root = document.createElement('div');
    root.innerHTML = '<input value="a"><textarea>b</textarea>';
    const before = readFieldValues(root);
    const host = document.createElement('div');
    host.className = 'markdown-editor-host';
    host.innerHTML = '<input value="toolbar">';
    root.appendChild(host);
    expect(readFieldValues(root)).toBe(before);
  });
});
