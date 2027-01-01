/** A disc lifts, glides and lands as one movement, and holds still for people who ask for less motion. */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { buildDiscParts, syncDisc, carrySlide, shownAt, stepDisc } from '../map/layers/token-disc.js';

// happy-dom has no 2D canvas, which Konva reads when it builds a shape.
beforeAll(() => {
  const make2dCtx = () => {
    const base = {
      canvas: null, fillStyle: '', strokeStyle: '', font: '',
      globalAlpha: 1, lineWidth: 1, textAlign: '', textBaseline: '',
      shadowColor: '', shadowBlur: 0, lineCap: '', lineJoin: '',
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 0 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createPattern: () => ({}),
    };
    return new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => undefined;
      },
      set(target, prop, value) { target[prop] = value; return true; },
    });
  };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind === '2d') {
      const ctx = make2dCtx();
      ctx.canvas = this;
      return ctx;
    }
    return orig ? orig.call(this, kind) : null;
  };
});

const palette = { tokenRim: 'white' };
const picture = { complete: true, naturalWidth: 270 };
let group;
let parts;
const sync = (isDragging, colors = palette, image = picture) => syncDisc(group, parts, { radius: 60, isDragging, palette: colors, picture: image });
const settle = () => { for (let i = 0; i < 90; i++) stepDisc(group, 16); };

beforeEach(() => {
  document.documentElement.classList.remove('reduced-motion');
  group = new Konva.Group();
  parts = buildDiscParts();
  group.add(parts.rim, parts.rimPicture, parts.portraitClip);
  sync(false);
});
afterEach(() => { document.documentElement.classList.remove('reduced-motion'); group.destroy(); });

describe('token lift', () => {
  it('rises over several frames', () => {
    sync(true);
    expect(group.scaleX()).toBe(1);
    stepDisc(group, 16);
    const first = group.scaleX();
    expect(first).toBeGreaterThan(1);
    settle();
    expect(group.scaleX()).toBeGreaterThan(first);
  });

  it('glides from where it was let go to its square, then lies flat', () => {
    sync(true);
    settle();
    sync(false);
    carrySlide(group, 12, -8);
    expect(group.offset()).toEqual({ x: -12 / group.scaleX(), y: 8 / group.scaleY() });
    settle();
    expect(group.offset()).toEqual({ x: 0, y: 0 });
    expect(group.scaleX()).toBe(1);
  });

  it('glides slower when a token at rest is moved, so that the eye can follow it', () => {
    carrySlide(group, 40, 40);
    expect(group.offset()).toEqual({ x: -40, y: -40 });
    stepDisc(group, 100);
    expect(group.offsetX()).toBeLessThan(-10);
    settle();
    expect(group.offset()).toEqual({ x: 0, y: 0 });
  });

  it('says on every frame where it is, for what is drawn beside it', () => {
    const seen = [];
    group.on('glide', () => seen.push(shownAt(group).x));
    carrySlide(group, 40, 0);
    settle();
    expect(seen[0]).toBeGreaterThan(20);
    expect(seen.at(-1)).toBeCloseTo(0);
  });

  it('jumps under reduced motion', () => {
    document.documentElement.classList.add('reduced-motion');
    sync(true);
    const lifted = group.scaleX();
    expect(lifted).toBeGreaterThan(1);
    sync(false);
    carrySlide(group, 12, 12);
    expect(group.offset()).toEqual({ x: 0, y: 0 });
    expect(group.scaleX()).toBe(1);
  });

  it('leaves the tokens of Classic flat, and lets them glide', () => {
    sync(false, {});
    sync(true, {});
    carrySlide(group, 12, 12);
    expect(group.scaleX()).toBe(1);
    expect(group.offset()).toEqual({ x: -12, y: -12 });
    settle();
    expect(group.scaleX()).toBe(1);
    expect(group.offset()).toEqual({ x: 0, y: 0 });
    expect(parts.rim.visible() || parts.rimPicture.visible()).toBe(false);
  });
});

describe('token rim', () => {
  it('is one picture whose disc covers the token and whose shadow lies around it', () => {
    sync(false);
    expect(parts.rimPicture.visible()).toBe(true);
    expect(parts.rimPicture.position()).toEqual({ x: -84, y: -78 });
    expect(parts.rimPicture.size()).toEqual({ width: 180, height: 182 });
    expect(parts.rim.visible()).toBe(false);
  });

  it.each([['the set has no picture', null], ['the picture is loading', { complete: false, naturalWidth: 0 }]])('is a drawn ring while %s', (_when, image) => {
    sync(false, palette, image);
    expect(parts.rimPicture.visible()).toBe(false);
    expect(parts.rim.visible()).toBe(true);
    expect(parts.rim.stroke()).toBe('white');
  });
});
