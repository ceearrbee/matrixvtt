/**
 * Bug regression: MapRenderer must initialize drawColor / drawWidth
 * so that the first stroke (before any user interaction with the
 * toolbar's color/width inputs) renders with valid attributes.
 *
 * Pre-fix, both fields were undefined until the user manually
 * fiddled with the toolbar's color picker / width select - which
 * meant the very first Line / Rect / Circle / Pencil stroke was
 * emitted as `{ color: undefined, width: undefined, … }` and Konva
 * drew it invisibly. mapRendererThemeColors.test.js checks the fields
 * on a real renderer.
 */
import { describe, it, expect } from 'vitest';
import { buildStroke } from '../map/input/tools.js';

describe('a stroke', () => {
  it('buildStroke produces non-undefined color/width given the constructor defaults', () => {
    const mrLike = { activeTool: 'line', drawColor: '#ff4444', drawWidth: 3 };
    const s = buildStroke(mrLike, { x: 0, y: 0 }, { x: 10, y: 10 });
    expect(s.color).toBe('#ff4444');
    expect(s.width).toBe(3);
  });
});
