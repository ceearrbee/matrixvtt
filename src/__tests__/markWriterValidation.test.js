import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { addTemplate } from '../state/writers/combat-writers.js';
import { addDrawing } from '../state/writers/world-writers.js';
import {
  validateWall,
  validateTemplate,
  validateStroke,
  MAX_STROKE_POINTS,
} from '../utils/schemas/content.js';

describe('Template Overwrite and Finite Numeric Guards', () => {
  it('rejects overwriting templates authored by other players', async () => {
    const doc = new Y.Doc();
    const templatesMap = doc.getMap('templates');
    templatesMap.set('tpl-1', { id: 'tpl-1', author_id: '@victim:hs', shape: 'circle' });

    const sm = {
      userId: '@attacker:hs',
      isGM: () => false,
      widgetManager: { userId: '@attacker:hs' },
      settings: { players_can_draw: true },
      yjs: { doc, templatesMap },
    };

    await expect(addTemplate(sm, { id: 'tpl-1', shape: 'cone', map_id: 'm1', origin: { col: 0, row: 0 } })).rejects.toThrow(/You can only overwrite your own templates/);

    const victimSm = {
      userId: '@victim:hs',
      isGM: () => false,
      widgetManager: { userId: '@victim:hs' },
      settings: { players_can_draw: true },
      yjs: { doc, templatesMap },
    };
    await addTemplate(victimSm, { id: 'tpl-1', shape: 'cone', map_id: 'm1', origin: { col: 0, row: 0 } });
    expect(templatesMap.get('tpl-1').shape).toBe('cone');
  });

  it('rejects non-finite origin coordinates and dimensions in addTemplate', async () => {
    const doc = new Y.Doc();
    const templatesMap = doc.getMap('templates');
    const sm = {
      userId: '@player:hs',
      isGM: () => false,
      widgetManager: { userId: '@player:hs' },
      settings: { players_can_draw: true },
      yjs: { doc, templatesMap },
    };

    await expect(addTemplate(sm, { id: 't2', shape: 'circle', map_id: 'm1', origin: { col: NaN, row: 1 } })).rejects.toThrow(/Template must have origin/);
    await expect(addTemplate(sm, { id: 't3', shape: 'circle', map_id: 'm1', origin: { col: 1, row: Infinity } })).rejects.toThrow(/Template must have origin/);
    await expect(addTemplate(sm, { id: 't4', shape: 'circle', map_id: 'm1', origin: { col: 0, row: 0 }, radius: NaN })).rejects.toThrow(/Template radius must be a number/);
    await expect(addTemplate(sm, { id: 't5', shape: 'line', map_id: 'm1', origin: { col: 0, row: 0 }, length: Infinity })).rejects.toThrow(/Template length must be a number/);
  });
});

describe('Drawing and Content Schema Bounds', () => {
  it('validateWall rejects non-finite coordinates', () => {
    expect(() => validateWall({ id: 'w1', map_id: 'm1', p1: { x: NaN, y: 0 }, p2: { x: 10, y: 10 } })).toThrow(/p1 {x, y}/);
    expect(() => validateWall({ id: 'w2', map_id: 'm1', p1: { x: 0, y: 0 }, p2: { x: Infinity, y: 10 } })).toThrow(/p2 {x, y}/);
    expect(validateWall({ id: 'w3', map_id: 'm1', p1: { x: 0, y: 0 }, p2: { x: 10, y: 10 } })).toBe(true);
  });

  it('validateTemplate rejects non-finite origin coordinates and dimensions', () => {
    expect(() => validateTemplate({ id: 't1', map_id: 'm1', shape: 'circle', origin: { col: NaN, row: 0 } })).toThrow(/origin {col, row}/);
    expect(() => validateTemplate({ id: 't2', map_id: 'm1', shape: 'circle', origin: { col: 0, row: 0 }, radius: Infinity })).toThrow(/Template radius must be a number/);
    expect(validateTemplate({ id: 't3', map_id: 'm1', shape: 'circle', origin: { col: 0, row: 0 }, radius: 10 })).toBe(true);
  });

  it('validateStroke and addDrawing reject non-finite points and arrays exceeding MAX_STROKE_POINTS', async () => {
    expect(() => validateStroke({ id: 's1', map_id: 'm1', type: 'pencil', points: [0, NaN] })).toThrow(/finite points/);
    expect(() => validateStroke({ id: 's2', map_id: 'm1', type: 'pencil', points: new Array(MAX_STROKE_POINTS + 1).fill(1) })).toThrow(/finite points/);

    const doc = new Y.Doc();
    const drawingsArray = doc.getArray('drawings');
    const sm = {
      isGM: () => false,
      settings: { players_can_draw: true },
      widgetManager: { userId: '@u:hs' },
      yjs: { drawingsArray },
    };

    await expect(addDrawing(sm, { id: 's1', type: 'pencil', points: [0, 0, NaN, 1] })).rejects.toThrow(/Invalid or oversized drawing stroke points/);
    await expect(addDrawing(sm, { id: 's2', type: 'pencil', points: new Array(MAX_STROKE_POINTS + 1).fill(0) })).rejects.toThrow(/Invalid or oversized drawing stroke points/);

    await addDrawing(sm, { id: 's3', type: 'pencil', points: [0, 0, 10, 10] });
    expect(drawingsArray.length).toBe(1);
  });
});
