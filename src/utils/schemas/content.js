/**
 * Schemas for items, spells, drawings, handouts, tables, pins, clocks and paths.
 */

import { hexColor, failIfNotObject, failValidation, parseOrThrow, validateImageUrlField } from './helpers.js';

export function validateItem(content) {
  failIfNotObject(content, 'Item');
  if (typeof content.name !== 'string' || !content.name) {
    failValidation('Item must have a name string');
  }
  if (content.quantity !== undefined && (typeof content.quantity !== 'number' || content.quantity < 0)) {
    failValidation('Item quantity must be a non-negative number');
  }
  // `null` should be tolerated alongside `undefined` - older schema
  // versions and hand-authored imports often store a cleared toggle as
  // `null`. Treating it as invalid silently drops otherwise-usable items
  // and leaves ghost entities on the server.
  if (content.equipped !== undefined && content.equipped !== null
      && typeof content.equipped !== 'boolean') {
    failValidation('Item equipped must be boolean');
  }
  if (content.attack_bonus !== undefined && content.attack_bonus !== null
      && !Number.isFinite(Number(content.attack_bonus))) {
    failValidation('Item attack_bonus must be a number');
  }
  validateImageUrlField(content, 'Item');
  return true;
}

export function validateSpell(content) {
  failIfNotObject(content, 'Spell');
  if (typeof content.name !== 'string' || !content.name) {
    failValidation('Spell must have a name string');
  }
  if (
    typeof content.level !== 'number' ||
    !Number.isInteger(content.level) ||
    content.level < 0 ||
    content.level > 9
  ) {
    failValidation('Spell level must be an integer 0-9');
  }
  if (content.prepared !== undefined && typeof content.prepared !== 'boolean') {
    failValidation('Spell prepared must be boolean');
  }
  if (content.save_ability !== undefined && content.save_ability !== null
      && !(typeof content.save_ability === 'string' && /^[A-Za-z ]{0,20}$/.test(content.save_ability))) {
    failValidation('Spell save_ability must be a short ability name');
  }
  validateImageUrlField(content, 'Spell');
  return true;
}

export const MAX_STROKE_POINTS = 5000;
export const STROKE_TYPES = ['pencil', 'line', 'rect', 'circle', 'cone'];

function isFinitePoint(p) {
  if (typeof p === 'number') return Number.isFinite(p);
  if (Array.isArray(p)) return p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  if (p && typeof p === 'object') return Number.isFinite(p.x) && Number.isFinite(p.y);
  return false;
}

export function areValidStrokePoints(points) {
  return Array.isArray(points) && points.length <= MAX_STROKE_POINTS && points.every(isFinitePoint);
}

export function validateStroke(stroke) {
  failIfNotObject(stroke, 'Stroke');
  if (!stroke.id) failValidation('Stroke must have an id');
  if (typeof stroke.map_id !== 'string' || !stroke.map_id) {
    failValidation('Stroke must have map_id string');
  }
  if (!STROKE_TYPES.includes(stroke.type)) {
    failValidation(`Invalid stroke type: ${stroke.type}`);
  }
  if (stroke.type === 'pencil' && (!Array.isArray(stroke.points) || stroke.points.length === 0)) {
    failValidation('Pencil stroke must have a non-empty points array');
  }
  if (stroke.points !== undefined) {
    if (!areValidStrokePoints(stroke.points)) {
      failValidation(`Stroke points must be an array of at most ${MAX_STROKE_POINTS} finite points`);
    }
  }
  if (stroke.color !== undefined) {
    parseOrThrow(hexColor, stroke.color, () => 'Invalid color format (must be #hex)');
  }
  return true;
}

export function validateDrawing(content) {
  failIfNotObject(content, 'Drawing');
  if (content.strokes) {
    if (!Array.isArray(content.strokes)) failValidation('strokes must be an array');
    content.strokes.forEach(validateStroke);
  } else if (content.id && content.type) {
    validateStroke(content);
  } else if (Object.keys(content).length > 0) {
    failValidation('Drawing content must be a tombstone, a stroke object, or a legacy {strokes} array');
  }
  return true;
}

export const TEMPLATE_SHAPES = ['circle', 'cone', 'line', 'square'];

export function validateTemplate(content) {
  failIfNotObject(content, 'Template');
  if (typeof content.id !== 'string' || !content.id) failValidation('Template must have id');
  if (typeof content.map_id !== 'string' || !content.map_id) {
    failValidation('Template must have map_id string');
  }
  if (!TEMPLATE_SHAPES.includes(content.shape)) {
    failValidation(`Invalid template shape: ${content.shape}`);
  }
  if (!content.origin || !Number.isFinite(content.origin.col) || !Number.isFinite(content.origin.row)) {
    failValidation('Template must have origin {col, row}');
  }
  if (content.color !== undefined) {
    parseOrThrow(hexColor, content.color, () => 'Invalid color format (must be #hex)');
  }
  for (const k of ['radius', 'length', 'width', 'rotation']) {
    if (content[k] !== undefined && !Number.isFinite(content[k])) {
      failValidation(`Template ${k} must be a number`);
    }
  }
  return true;
}

export function validateWall(content) {
  failIfNotObject(content, 'Wall');
  if (typeof content.id !== 'string' || !content.id) failValidation('Wall must have id');
  if (typeof content.map_id !== 'string' || !content.map_id) {
    failValidation('Wall must have map_id string');
  }
  const p1 = content.p1, p2 = content.p2;
  if (!p1 || !Number.isFinite(p1.x) || !Number.isFinite(p1.y)) {
    failValidation('Wall must have p1 {x, y}');
  }
  if (!p2 || !Number.isFinite(p2.x) || !Number.isFinite(p2.y)) {
    failValidation('Wall must have p2 {x, y}');
  }
  for (const k of ['blocks_sight', 'blocks_movement', 'is_portal', 'is_open', 'players_see']) {
    if (content[k] !== undefined && typeof content[k] !== 'boolean') {
      failValidation(`Wall ${k} must be boolean`);
    }
  }
  return true;
}

export function validateLight(content) {
  failIfNotObject(content, 'Light');
  if (typeof content.id !== 'string' || !content.id) failValidation('Light must have id');
  if (typeof content.map_id !== 'string' || !content.map_id) {
    failValidation('Light must have map_id string');
  }
  if (typeof content.x !== 'number' || !Number.isFinite(content.x)) {
    failValidation('Light must have numeric x');
  }
  if (typeof content.y !== 'number' || !Number.isFinite(content.y)) {
    failValidation('Light must have numeric y');
  }
  if (typeof content.radius_px !== 'number' || content.radius_px < 0) {
    failValidation('Light must have non-negative numeric radius_px');
  }
  if (content.intensity !== undefined && typeof content.intensity !== 'number') {
    failValidation('Light intensity must be a number');
  }
  if (content.color !== undefined && content.color !== null && content.color !== '') {
    if (typeof content.color !== 'string') failValidation('Light color must be a string');
  }
  return true;
}

export function validatePin(content) {
  failIfNotObject(content, 'Pin');
  if (typeof content.id !== 'string' || !content.id) failValidation('Pin must have id');
  if (typeof content.map_id !== 'string' || !content.map_id) {
    failValidation('Pin must have map_id string');
  }
  if (typeof content.col !== 'number' || !Number.isFinite(content.col)) {
    failValidation('Pin must have numeric col');
  }
  if (typeof content.row !== 'number' || !Number.isFinite(content.row)) {
    failValidation('Pin must have numeric row');
  }
  if (typeof content.label !== 'string') failValidation('Pin must have label string');
  if (content.color !== undefined && content.color !== null && content.color !== '') {
    parseOrThrow(hexColor, content.color, () => 'Invalid pin color (must be #hex)');
  }
  if (content.gm_only !== undefined && typeof content.gm_only !== 'boolean') {
    failValidation('Pin gm_only must be boolean');
  }
  // A door names the pin it leads to; the arrival pin already knows
  // its own map, so a pin never stores a map id it could outlive.
  if (content.target_pin_id !== undefined && content.target_pin_id !== null
      && typeof content.target_pin_id !== 'string') {
    failValidation('Pin target_pin_id must be a string');
  }
  for (const key of ['shows_map', 'shows_trail']) {
    if (content[key] !== undefined && typeof content[key] !== 'boolean') failValidation(`Pin ${key} must be boolean`);
  }
  return true;
}

const NAME_MAX = 200;

export function validateClock(content) {
  failIfNotObject(content, 'Clock');
  if (typeof content.id !== 'string' || !content.id) failValidation('Clock must have id');
  if (typeof content.name !== 'string' || !content.name || content.name.length > NAME_MAX) {
    failValidation(`Clock must have a name of 1 to ${NAME_MAX} characters`);
  }
  if (!Number.isInteger(content.segments) || content.segments < 2 || content.segments > 12) {
    failValidation('Clock segments must be a whole number from 2 to 12');
  }
  if (!Number.isInteger(content.filled) || content.filled < 0 || content.filled > content.segments) {
    failValidation('Clock filled must be a whole number from 0 to its segments');
  }
  if (typeof content.gm_only !== 'boolean') failValidation('Clock gm_only must be boolean');
  return true;
}

export function validatePath(content) {
  failIfNotObject(content, 'Path');
  for (const key of ['id', 'map_id', 'from_pin_id', 'to_pin_id']) {
    if (typeof content[key] !== 'string' || !content[key]) failValidation(`Path must have ${key} string`);
  }
  if (content.from_pin_id === content.to_pin_id) failValidation('Path must join two different pins');
  if (typeof content.gm_only !== 'boolean') failValidation('Path gm_only must be boolean');
  for (const key of ['label', 'cost']) {
    if (content[key] !== undefined && (typeof content[key] !== 'string' || content[key].length > NAME_MAX)) {
      failValidation(`Path ${key} must be a string of up to ${NAME_MAX} characters`);
    }
  }
  return true;
}

export function validateHandout(content) {
  failIfNotObject(content, 'Handout');
  if (typeof content.title !== 'string' || !content.title) {
    failValidation('Handout must have title string');
  }
  validateImageUrlField(content, 'Handout');
  return true;
}

export function validateTable(content) {
  failIfNotObject(content, 'Table');
  if (typeof content.name !== 'string' || !content.name) {
    failValidation('Table must have name string');
  }
  if (!Array.isArray(content.entries)) {
    failValidation('Table must have entries array');
  }
  return true;
}
