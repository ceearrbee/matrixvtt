import { describe, it, expect, beforeEach } from 'vitest';
import { isTypingTarget } from '../ui/is-typing-target.js';

function mount(html) {
  document.body.innerHTML = html;
  return document.querySelector('[data-target]');
}

beforeEach(() => { document.body.innerHTML = ''; });

describe('isTypingTarget', () => {
  it('is false for nothing and for a plain button', () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(mount('<button data-target>Go</button>'))).toBe(false);
  });

  it('is true for text fields and selects', () => {
    expect(isTypingTarget(mount('<input data-target>'))).toBe(true);
    expect(isTypingTarget(mount('<textarea data-target></textarea>'))).toBe(true);
    expect(isTypingTarget(mount('<select data-target></select>'))).toBe(true);
  });

  it('is true inside a contenteditable region', () => {
    expect(isTypingTarget(mount('<div contenteditable="true"><p data-target>x</p></div>'))).toBe(true);
    expect(isTypingTarget(mount('<div contenteditable="false"><p data-target>x</p></div>'))).toBe(false);
  });

  it('is true inside widgets that use arrow keys or letters themselves', () => {
    expect(isTypingTarget(mount('<div role="listbox"><div role="option" data-target>a</div></div>'))).toBe(true);
    expect(isTypingTarget(mount('<div role="tablist"><button role="tab" data-target>a</button></div>'))).toBe(true);
    expect(isTypingTarget(mount('<ul role="list"><li><button data-target>a</button></li></ul>'))).toBe(true);
  });

  it('is true inside an open modal', () => {
    expect(isTypingTarget(mount('<div role="dialog" aria-modal="true"><button data-target>Ok</button></div>'))).toBe(true);
  });
});
