import { describe, it, expect } from 'vitest';
import * as constants from '../utils/constants.js';
import * as uiConstants from '../utils/ui-constants.js';

const TABLES = {
  ...Object.fromEntries(['STORAGE_KEYS', 'ENTITY_TYPES', 'INITIATIVE_MODES', 'DISPOSITIONS', 'EVENT_TYPES',
    'YJS_EVENT_TYPES', 'VTT_EVENTS', 'TABS', 'DEFAULTS'].map((k) => [k, constants[k]])),
  ...Object.fromEntries(['HP_COLORS', 'MODAL_WIDTHS', 'FOG_MODES', 'TOKEN_COLORS', 'MARQUEE_MODES', 'MAP_COLORS', 'DRAW_COLORS']
    .map((k) => [k, uiConstants[k]])),
};

describe('shared constant tables', () => {
  for (const [name, table] of Object.entries(TABLES)) {
    it(`${name} is frozen, so a typo in a key fails the typecheck`, () => {
      expect(table).toBeDefined();
      expect(Object.isFrozen(table)).toBe(true);
    });
  }
});
