// A file picker is a real button that keyboard users can reach; it opens the hidden input and hands over the chosen file.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { h } from 'preact';
import { render, cleanup, fireEvent, screen } from '@testing-library/preact';
import { FilePickButton } from '../ui/FilePickButton.jsx';

afterEach(cleanup);

describe('FilePickButton', () => {
  it('is a focusable button that opens the file input', () => {
    render(h(FilePickButton, { label: 'Import map', accept: '.json', onFile: vi.fn() }));
    const button = screen.getByRole('button', { name: 'Import map' });
    const input = /** @type {HTMLInputElement} */ (document.querySelector('input[type="file"]'));
    expect(input.accept).toBe('.json');
    expect(input.tabIndex).toBe(-1);
    const click = vi.spyOn(input, 'click');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(click).toHaveBeenCalled();
  });

  it('hands over the chosen file once and resets so the same file can be picked again', () => {
    const onFile = vi.fn();
    render(h(FilePickButton, { label: 'Import', accept: '.json', onFile }));
    const input = /** @type {HTMLInputElement} */ (document.querySelector('input[type="file"]'));
    const file = new File(['{}'], 'a.json');
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    fireEvent.change(input);
    expect(onFile).toHaveBeenCalledWith(file);
    expect(input.value).toBe('');
  });

  it('does nothing when the picker is dismissed', () => {
    const onFile = vi.fn();
    render(h(FilePickButton, { label: 'Import', accept: '.json', onFile }));
    const input = /** @type {HTMLInputElement} */ (document.querySelector('input[type="file"]'));
    Object.defineProperty(input, 'files', { value: [], configurable: true });
    fireEvent.change(input);
    expect(onFile).not.toHaveBeenCalled();
  });
});

describe('file pickers across the app', () => {
  it.each([
    'src/ui/MapsList.jsx',
    'src/ui/settings/BackupSection.jsx',
    'src/ui/settings/RulesetSettings.jsx',
    'src/ui/RulesetValidator.jsx',
  ])('%s uses FilePickButton instead of a label around a hidden input', (path) => {
    const src = readFileSync(path, 'utf8');
    expect(src).not.toMatch(/type: 'file'/);
    expect(src).toMatch(/FilePickButton/);
  });
});
