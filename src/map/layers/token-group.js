/**
 * One token's Konva group: building its named children once and
 * updating them from token state on every sync.
 */

import Konva from 'konva';
import { conditionBadge } from '../../state/rulesets.js';
import { HP_COLORS, TOKEN_COLORS } from '../../utils/ui-constants.js';
import { hpColorForRatio, TOKEN_LABEL_FONT } from '../theme-colors.js';
import { isTokenHpVisible } from '../../utils/token-visibility.js';
import { initialsOf, shortName } from '../../utils/format.js';
import { cellToPixel, gridTypeOf } from '../../utils/grid-coords.js';
import { currentTurnTokenId } from '../../state/reader.js';
import { drawsGmView } from '../view-as-player.js';
import { getOrLoadImage, isLoaded } from './image-cache.js';
import { renderTokenOverlays } from '../token-overlays-draw.js';
import { buildDiscParts, syncDisc, carrySlide } from './token-disc.js';

const PULSE_PERIOD_MS = 1200;
const ARROW_OVERHANG_PX = 5;
const BADGE_TEXT_PX = 10;

export function getActiveCombatantRingAlpha(t) {
  const time = t ?? performance.now();
  return 0.7 + 0.3 * Math.cos((2 * Math.PI * time) / PULSE_PERIOD_MS);
}

export function facingArrowEnd({ x, y, radius, facing }) {
  if (facing === null || facing === undefined || !Number.isFinite(facing)) return null;
  const reach = (Number.isFinite(radius) ? radius : 18) + ARROW_OVERHANG_PX;
  const bx = Number.isFinite(x) ? x : 0;
  const by = Number.isFinite(y) ? y : 0;
  const fx = bx + Math.cos(facing) * reach;
  const fy = by + Math.sin(facing) * reach;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  return { x: fx, y: fy };
}

export function tokenCentre(t, map, gridType) {
  const cellPx = Number.isFinite(map?.cell_px) && map.cell_px > 0 ? map.cell_px : 40;
  const size = Number.isFinite(t?.size) && t.size > 0 ? t.size : 1;
  const col = Number.isFinite(t?.col) ? t.col : 0;
  const row = Number.isFinite(t?.row) ? t.row : 0;
  if (size === 1) {
    const p = cellToPixel(map, col, row, gridType);
    const px = Number.isFinite(p?.x) ? p.x : 0;
    const py = Number.isFinite(p?.y) ? p.y : 0;
    return { x: px, y: py, cellPx, size };
  }
  return {
    x: (col + size / 2) * cellPx,
    y: (row + size / 2) * cellPx,
    cellPx,
    size,
  };
}

export function tokenRadius(size, cellPx) {
  const validSize = Number.isFinite(size) && size > 0 ? size : 1;
  const validPx = Number.isFinite(cellPx) && cellPx > 0 ? cellPx : 40;
  const r = (validSize * validPx) / 2 - 2;
  return Number.isFinite(r) && r > 0 ? r : 18;
}

const AURA_SLOTS = 4;
const AURA_DEFAULT_OPACITY = 0.18;
const CONDITION_SLOTS = 6;

// Each token group's named children, so the per-frame update path reads
// a reference instead of searching for one. Konva resolves a `.name`
// selector by walking the whole subtree and re-parsing the selector at
// every node it visits, and updateGroup wants two dozen children on
// each frame of a drag or a turn-ring pulse. The nodes keep their
// names, so findOne still works for the paths that run rarely. Weak so
// a destroyed group's entry goes with it.
export const partsOf = new WeakMap();

export function buildGroup() {
  const group = new Konva.Group();
  const parts = { auraCircles: [], conds: [] };
  const add = (parent, name, node) => {
    node.name(name);
    parent.add(node);
    parts[name] = node;
    return node;
  };

  // Auras render behind everything else (selection ring, body, etc.),
  // so add the group FIRST. Pre-allocate AURA_SLOTS circles per the
  // same allocation-free pattern used for conditions.
  const auraGroup = add(group, 'auras', new Konva.Group({ listening: false }));
  for (let i = 0; i < AURA_SLOTS; i++) {
    parts.auraCircles.push(add(auraGroup, `aura-${i}`, new Konva.Circle({
      visible: false, listening: false,
      strokeEnabled: false,
    })));
  }
  const disc = buildDiscParts();
  add(group, 'selRing', new Konva.Circle({ visible: false, listening: false }));
  add(group, 'body', new Konva.Circle({}));
  add(group, 'portraitClip', disc.portraitClip);
  add(disc.portraitClip, 'sprite', new Konva.Image({ visible: false, listening: false, image: undefined }));
  add(group, 'rim', disc.rim);
  add(group, 'rimPicture', disc.rimPicture);
  add(group, 'initials', new Konva.Text({ listening: false, align: 'center', verticalAlign: 'middle', fill: 'white' }));
  add(group, 'hpBg', new Konva.Rect({ visible: false, listening: false, fill: 'rgba(0,0,0,0.5)' }));
  add(group, 'hpFg', new Konva.Rect({ visible: false, listening: false }));
  add(group, 'deathX', new Konva.Text({ visible: false, listening: false, text: '✕', fill: 'rgba(226,75,74,0.8)', align: 'center', verticalAlign: 'middle' }));
  add(group, 'rulesetOverlays', new Konva.Shape({
    listening: false,
    sceneFunc: (context, shape) => {
      const data = shape.getAttr('data');
      if (!data) return;
      renderTokenOverlays(context._context, data.token, data.overlays, data.x, data.y, data.radius);
    },
  }));
  add(group, 'facing', new Konva.Line({ visible: false, listening: false, stroke: HP_COLORS.WARN, lineCap: 'round' }));
  // wrap: 'none' so long names ("Orc War Boss", "Lieutenant Orc") stay on a
  // single line instead of breaking into stacks that collide with adjacent
  // tokens' labels. Single-line labels may still overlap horizontally on
  // crowded maps, but each remains readable as one piece.
  // `ellipsis: true` (with wrap:'none' + a set width) truncates an over-long
  // single name to its box with "…" instead of bleeding past it into the next
  // token - e.g. "Lieutenant Orc" → "Lieuten…" on a phone.
  add(group, 'name', new Konva.Text({ listening: false, fill: 'white', align: 'center', wrap: 'none', ellipsis: true, shadowColor: 'black', shadowBlur: 4, fillAfterStrokeEnabled: true, lineJoin: 'round' }));

  group.on('mouseenter mouseleave', (e) => {
    if (!group.getAttr('nameHidden')) return;
    parts.name.visible(e.type === 'mouseenter');
    group.getLayer()?.batchDraw();
  });

  // Pre-allocate 6 condition slots (the visible cap in updateGroup's
  // conditions ring) and mutate them on render: reallocating Konva
  // nodes per token per frame stalls token drags.
  const conditions = add(group, 'conditions', new Konva.Group({ listening: false }));
  for (let i = 0; i < CONDITION_SLOTS; i++) {
    parts.conds.push({
      dot: add(conditions, `condDot-${i}`, new Konva.Circle({
        visible: false, listening: false,
      })),
      txt: add(conditions, `condText-${i}`, new Konva.Text({
        visible: false, listening: false,
        align: 'center', verticalAlign: 'middle',
      })),
    });
  }
  partsOf.set(group, parts);
  return group;
}

/**
 * Resolve a token's aura list, supporting:
 *   - new generic shape: token.auras = [{ radius, color?, opacity? }, …]
 *   - legacy single-aura shape: token.aura_radius + token.aura_color
 * Returns [] for "no aura." Skips entries with non-positive radius.
 */
function resolveAuras(token) {
  if (Array.isArray(token?.auras) && token.auras.length > 0) {
    return token.auras
      .filter((a) => Number(a?.radius) > 0)
      .slice(0, AURA_SLOTS);
  }
  const legacyRadius = Number(token?.aura_radius);
  if (legacyRadius > 0) {
    return [{ radius: legacyRadius, color: token.aura_color }];
  }
  return [];
}

function syncAuras(group, token, cellPx) {
  const items = resolveAuras(token);
  const circles = partsOf.get(group).auraCircles;
  for (let i = 0; i < circles.length; i++) {
    const circle = circles[i];
    const a = items[i];
    if (!a) {
      circle.visible(false);
      continue;
    }
    const opacity = Number.isFinite(Number(a.opacity)) ? Number(a.opacity) : AURA_DEFAULT_OPACITY;
    const aRadius = Number(a.radius);
    const radiusPx = Number.isFinite(aRadius) && aRadius > 0 ? aRadius * cellPx : 0;
    circle.visible(radiusPx > 0);
    circle.position({ x: 0, y: 0 });
    circle.radius(radiusPx);
    circle.fill(a.color || TOKEN_COLORS.AURA_DEFAULT);
    circle.opacity(Math.max(0, Math.min(1, opacity)));
  }
}

export function updateGroup(group, token, id, mr) {
  const map = mr.state?.map;
  const gridType = gridTypeOf(mr.state);
  const preview = mr._dragPreview?.get(id);
  const placed = preview ? { ...token, ...preview } : token;
  const { x: wx, y: wy, cellPx, size } = tokenCentre(placed, map, gridType);
  const radius = tokenRadius(size, cellPx);
  const zoom = Number.isFinite(mr.zoom) && mr.zoom > 0 ? mr.zoom : 1;
  const parts = partsOf.get(group);

  if (!group.isDragging()) {
    const validWx = Number.isFinite(wx) ? wx : 0;
    const validWy = Number.isFinite(wy) ? wy : 0;
    const was = group.position();
    group.position({ x: validWx, y: validWy });
    carrySlide(group, was.x - validWx, was.y - validWy);
  }
  const x = 0;
  const y = 0;

  group.opacity(token.visible === false ? 0.4 : 1);

  syncAuras(group, token, cellPx);

  const palette = mr._colors || {};
  const font = palette.labelFont || TOKEN_LABEL_FONT;

  const sel = parts.selRing;
  const isSelected = id === mr.selectedToken;
  sel.visible(isSelected);
  if (isSelected) {
    sel.position({ x, y });
    sel.radius(radius + 4);
    sel.stroke(palette.selected || TOKEN_COLORS.AREA_SELECT);
    sel.strokeWidth(3 / zoom);
    sel.fillEnabled(false);
  }

  const isTurn = currentTurnTokenId(mr.state?.initiative) === id;
  const turn = mr._turnRing;
  if (isTurn && turn) {
    turn.visible(true);
    turn.position(group.position());
    turn.radius(radius + 8);
    turn.stroke(palette.turn || HP_COLORS.WARN);
    turn.strokeWidth(3 / zoom);
    turn.opacity(getActiveCombatantRingAlpha());
    turn.fillEnabled(false);
  }

  const isDragging = group.isDragging() || id === mr.draggedToken;

  const body = parts.body;
  const sprite = parts.sprite;
  const initials = parts.initials;
  const img = token.image_url ? getOrLoadImage(mr, token.image_url, `t-${id}`) : null;
  const hasPortrait = isLoaded(img);
  syncDisc(group, parts, { radius, isDragging, palette, picture: getOrLoadImage(mr, palette.tokenImage) });
  if (hasPortrait) {
    sprite.visible(true);
    sprite.image(img);
    sprite.position({ x: x - radius, y: y - radius });
    sprite.size({ width: radius * 2, height: radius * 2 });
    body.visible(true);
    body.position({ x, y });
    body.radius(radius);
    body.fill(token.color || TOKEN_COLORS.BODY_FALLBACK);
    body.stroke(undefined);
    initials.visible(false);
  } else {
    sprite.visible(false);
    body.visible(true);
    body.position({ x, y });
    body.radius(radius);
    body.fill(token.color || TOKEN_COLORS.BODY_FALLBACK);
    initials.visible(true);
    initials.text(initialsOf(token.name));
    const fontPx = radius * 0.8;
    initials.fontSize(fontPx);
    initials.fontFamily(font);
    // Konva.Text positions by top-left; centre it on (x, y) manually
    // because width/height need to be set for align/verticalAlign to apply.
    initials.width(radius * 2);
    initials.height(radius * 2);
    initials.position({ x: x - radius, y: y - radius });
  }

  // Ruleset overlays vs legacy HP bar - mutually exclusive, matches the
  // old drawRulesetOverlays branch.
  const overlaysCfg = mr.state?.settings?.systemConfig?.token?.overlays;
  const showHP = isTokenHpVisible(mr.state, token, drawsGmView(mr));
  const rulesetOverlays = parts.rulesetOverlays;
  const hpBg = parts.hpBg;
  const hpFg = parts.hpFg;
  const deathX = parts.deathX;

  if (Array.isArray(overlaysCfg) && overlaysCfg.length > 0 && showHP) {
    rulesetOverlays.visible(true);
    rulesetOverlays.setAttr('data', {
      token,
      overlays: overlaysCfg.map((o) => ({ ...o, _zoom: zoom })),
      x,
      y,
      radius,
    });
    hpBg.visible(false);
    hpFg.visible(false);
    deathX.visible(false);
  } else {
    rulesetOverlays.visible(false);
    if (showHP && token.hp_max > 0) {
      const pct = Math.max(0, Math.min(1, token.hp_current / token.hp_max));
      const color = hpColorForRatio(pct, palette);
      // 6 px reads at default zoom; 4 px (the old size) was almost
      // invisible in the screenshot. The label below the bar shifts
      // by the same 2 px via the existing `+ 10` offset.
      hpBg.visible(true);
      hpBg.position({ x: x - radius, y: y + radius + 2 });
      hpBg.size({ width: radius * 2, height: 6 });
      hpFg.visible(true);
      hpFg.position({ x: x - radius, y: y + radius + 2 });
      hpFg.size({ width: radius * 2 * pct, height: 6 });
      hpFg.fill(color);
      if (token.hp_current <= 0) {
        deathX.visible(true);
        deathX.text('✕');
        deathX.fontSize(radius);
        deathX.fontFamily('sans-serif');
        deathX.fontStyle('bold');
        deathX.width(radius * 2);
        deathX.height(radius * 2);
        deathX.position({ x: x - radius, y: y - radius });
      } else {
        deathX.visible(false);
      }
    } else {
      hpBg.visible(false);
      hpFg.visible(false);
      deathX.visible(false);
    }
  }

  // Facing arrow.
  const facing = parts.facing;
  const end = facingArrowEnd({ x, y, radius, facing: token.facing });
  if (end) {
    facing.visible(true);
    facing.points([x, y, end.x, end.y]);
    facing.strokeWidth(2 / zoom);
  } else {
    facing.visible(false);
  }

  // Name label: set only the text/font here. Width + position are owned
  // by placeTokenLabels (the post-position pass), so this per-token sync -
  // which re-runs every frame while the current-turn ring animates - does
  // NOT reset the label and fight the stacking placement.
  const name = parts.name;
  name.text(shortName(token.name));
  name.fontSize(Math.max(10, 12 / zoom));
  name.fontFamily(font);
  name.fontStyle(palette.tokenLabelWeight || 'normal');
  outlineName(name, palette.labelOutline, zoom);

  // Conditions around perimeter - mutate the 6 pre-allocated
  // (Circle, Text) pairs from buildGroup; no destroyChildren.
  const systemConfig = mr.state?.settings?.systemConfig;
  const conds = token.conditions || [];
  const br = 7 / zoom;
  for (let i = 0; i < CONDITION_SLOTS; i++) {
    const { dot, txt } = parts.conds[i];
    const c = conds[i];
    if (c == null) {
      dot.visible(false);
      txt.visible(false);
      continue;
    }
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / CONDITION_SLOTS;
    const cx = x + (radius + 2) * Math.cos(angle);
    const cy = y + (radius + 2) * Math.sin(angle);
    dot.visible(true);
    dot.position({ x: cx, y: cy });
    dot.radius(br);
    dot.fill(palette.badgeBg);
    txt.visible(true);
    txt.position({ x: cx - br, y: cy - br });
    txt.width(br * 2);
    txt.height(br * 2);
    txt.text(conditionBadge(systemConfig, token, c));
    txt.fontSize(BADGE_TEXT_PX / zoom);
    txt.fontFamily(font);
    txt.fill(palette.badgeText || HP_COLORS.WARN);
  }
}

/** A white name needs a dark outline to read on a pale map. A look without a colour for it keeps the shadow only. */
export function outlineName(name, color, zoom) {
  name.strokeEnabled(!!color);
  if (!color) return;
  name.stroke(color);
  name.strokeWidth(3 / zoom);
}
