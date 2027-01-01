/**
 * Barrel over the domain-split writer modules.
 *
 * Each writer module handles one cohesive concern; this barrel exists
 * because `StateManager` and a few callers already import from
 * `./writer.js`. New code should import the domain-specific file:
 *   - writers/world-writers.js    → fog, maps, walls, drawings
 *   - writers/clock-path-writers.js → clocks and pin-to-pin paths
 *   - writers/guide-writers.js    → guides and their progress
 *   - writers/pack-writers.js     → additive pack import
 *   - writers/entity-writers.js   → tokens + per-collection CRUD
 *   - writers/combat-writers.js   → initiative, damage, templates
 *   - writers/session-writers.js  → settings
 *   - writers/asset-writers.js    → the room's uploaded-media library
 *   - writers/generated-walls.js  → walls derived from a generated layout
 *   - writers/map-connection-writer.js → a pair of travel pins between two maps
 *   - writers/map-grid-writer.js  → a grid calibration and the entities it moves
 */

export * from './writers/world-writers.js';
export * from './writers/clock-path-writers.js';
export * from './writers/guide-writers.js';
export * from './writers/pack-writers.js';
export * from './writers/entity-writers.js';
export * from './writers/combat-writers.js';
export * from './writers/session-writers.js';
export * from './writers/asset-writers.js';
export * from './writers/generated-walls.js';
export * from './writers/map-connection-writer.js';
export * from './writers/map-grid-writer.js';
