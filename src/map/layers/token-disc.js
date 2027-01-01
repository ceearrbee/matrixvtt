/**
 * What makes a token read as a disc on the table: a rim with its shadow, a
 * round clip for the portrait, and the way it lifts and lands. A look asks for
 * them by setting `tokenRim`. Without it a token stays flat. Every token glides
 * to its new square.
 */
import Konva from 'konva';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { isLoaded } from './image-cache.js';

const RIM_SHARE = 0.13;
// The rim's picture measured in radii of the disc: its shadow lies around it.
const PICTURE = { x: -1.4, y: -1.3, width: 3, height: 182 / 60 };
const LIFTED_SCALE = 1.08;
const LIFT_MS = 55;
const DROP_MS = 40;
// Slower than a drop, so that the eye can follow a move somebody else made.
const MOVE_MS = 110;

const poses = new WeakMap();

export function buildDiscParts() {
  return {
    rim: new Konva.Circle({ visible: false, listening: false, fillEnabled: false }),
    rimPicture: new Konva.Image({ visible: false, listening: false, image: undefined }),
    portraitClip: new Konva.Group({ listening: false }),
  };
}

export function syncDisc(group, parts, { radius, isDragging, palette, picture }) {
  const { rim, rimPicture, portraitClip } = parts;
  const isDisc = Boolean(palette.tokenRim);
  const hasPicture = isDisc && isLoaded(picture);
  rim.visible(isDisc && !hasPicture);
  rimPicture.visible(hasPicture);
  if (!isDisc) {
    portraitClip.clipFunc(null);
  } else {
    syncRim(rim, rimPicture, { radius, palette, picture, hasPicture });
    portraitClip.clipFunc((ctx) => ctx.arc(0, 0, radius, 0, Math.PI * 2, false));
  }
  aimPose(group, isDisc && isDragging ? 1 : 0);
}

function syncRim(rim, rimPicture, { radius, palette, picture, hasPicture }) {
  if (hasPicture) {
    rimPicture.image(picture);
    rimPicture.position({ x: PICTURE.x * radius, y: PICTURE.y * radius });
    rimPicture.size({ width: PICTURE.width * radius, height: PICTURE.height * radius });
  } else {
    const rimWidth = radius * RIM_SHARE;
    rim.radius(radius - rimWidth / 2);
    rim.stroke(palette.tokenRim);
    rim.strokeWidth(rimWidth);
  }
}

function aimPose(group, target) {
  let pose = poses.get(group);
  if (!pose) {
    pose = { lift: target, slideX: 0, slideY: 0, slideMs: MOVE_MS };
    poses.set(group, pose);
  }
  if (target === 1 && pose.target === 0) group.moveToTop();
  pose.target = target;
  settleOrAnimate(group, pose);
}

/** The token got a new square, so it starts at this offset from it and glides in. */
export function carrySlide(group, dx, dy) {
  const pose = poses.get(group);
  if (!pose || (dx === 0 && dy === 0)) return;
  pose.slideMs = pose.lift === 0 ? MOVE_MS : DROP_MS;
  pose.slideX += dx;
  pose.slideY += dy;
  settleOrAnimate(group, pose);
}

/** Where the token is drawn, which is short of its square while it glides. */
export function shownAt(group) {
  const { slideX = 0, slideY = 0 } = poses.get(group) ?? {};
  return { x: group.x() + slideX, y: group.y() + slideY };
}

/** One frame of the movement. Returns false once the disc lies still. */
export function stepDisc(group, ms) {
  const pose = poses.get(group);
  if (!pose) return false;
  pose.lift += (pose.target - pose.lift) * (1 - Math.exp(-ms / LIFT_MS));
  const left = Math.exp(-ms / pose.slideMs);
  pose.slideX *= left;
  pose.slideY *= left;
  const isMoving = Math.abs(pose.target - pose.lift) > 0.01
    || Math.hypot(pose.slideX, pose.slideY) > 0.3;
  if (!isMoving) finish(pose);
  applyPose(group, pose);
  group.fire('glide');
  return isMoving;
}

function settleOrAnimate(group, pose) {
  if (prefersReducedMotion()) finish(pose);
  applyPose(group, pose);
  const layer = group.getLayer();
  const isStill = pose.lift === pose.target && !pose.slideX && !pose.slideY;
  if (isStill || !layer || pose.animation?.isRunning()) return;
  pose.animation = new Konva.Animation((frame) => {
    if (!group.getLayer() || !stepDisc(group, frame.timeDiff)) pose.animation.stop();
  }, layer);
  pose.animation.start();
}

function finish(pose) {
  pose.lift = pose.target;
  pose.slideX = 0;
  pose.slideY = 0;
}

function applyPose(group, { lift, slideX, slideY }) {
  const scale = 1 + (LIFTED_SCALE - 1) * lift;
  group.scale({ x: scale, y: scale });
  group.offset({ x: slideX ? -slideX / scale : 0, y: slideY ? -slideY / scale : 0 });
}
