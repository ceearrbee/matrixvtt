/**
 * What makes a token read as a disc on the table: a rim with its shadow, a
 * round clip for the portrait, and the way it lifts, glides and lands. A look
 * asks for them by setting `tokenRim`. Without it a token stays flat.
 */
import Konva from 'konva';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { isLoaded } from './image-cache.js';

const RIM_SHARE = 0.13;
// The rim's picture measured in radii of the disc: its shadow lies around it.
const PICTURE = { x: -1.4, y: -1.3, width: 3, height: 182 / 60 };
const LIFTED_SCALE = 1.08;
const LIFT_MS = 55;
const SLIDE_MS = 40;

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
    dropPose(group);
    portraitClip.clipFunc(null);
    return;
  }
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
  portraitClip.clipFunc((ctx) => ctx.arc(0, 0, radius, 0, Math.PI * 2, false));

  const target = isDragging ? 1 : 0;
  let pose = poses.get(group);
  if (!pose) {
    pose = { lift: target, slideX: 0, slideY: 0 };
    poses.set(group, pose);
  }
  if (target === 1 && pose.target === 0) group.moveToTop();
  pose.target = target;
  settleOrAnimate(group, pose);
}

/** The disc was let go at an offset from its square, so it starts there and glides in. */
export function carrySlide(group, dx, dy) {
  const pose = poses.get(group);
  if (!pose || pose.lift === 0 || (dx === 0 && dy === 0)) return;
  pose.slideX += dx;
  pose.slideY += dy;
  settleOrAnimate(group, pose);
}

/** One frame of the movement. Returns false once the disc lies still. */
export function stepDisc(group, ms) {
  const pose = poses.get(group);
  if (!pose) return false;
  pose.lift += (pose.target - pose.lift) * (1 - Math.exp(-ms / LIFT_MS));
  const left = Math.exp(-ms / SLIDE_MS);
  pose.slideX *= left;
  pose.slideY *= left;
  const isMoving = Math.abs(pose.target - pose.lift) > 0.01
    || Math.hypot(pose.slideX, pose.slideY) > 0.3;
  if (!isMoving) finish(pose);
  applyPose(group, pose);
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

function dropPose(group) {
  const pose = poses.get(group);
  if (!pose) return;
  pose.animation?.stop();
  poses.delete(group);
  group.scale({ x: 1, y: 1 });
  group.offset({ x: 0, y: 0 });
}
