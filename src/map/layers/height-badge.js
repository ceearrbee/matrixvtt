/** How far above or below the ground a token is, on a small plate at its right edge. */
import Konva from 'konva';
import { HP_COLORS } from '../../utils/ui-constants.js';
import { heightOf } from '../../utils/token-height.js';

const TEXT_PX = 11;

export function buildHeightBadge() {
  const badge = new Konva.Label({ visible: false, listening: false });
  badge.add(new Konva.Tag({ cornerRadius: 3, listening: false }));
  badge.add(new Konva.Text({ fontSize: TEXT_PX, padding: 3, listening: false }));
  return badge;
}

export function syncHeightBadge(badge, token, { radius, zoom, palette, font }) {
  const height = heightOf(token);
  badge.visible(height !== 0);
  if (height === 0) return;
  const text = badge.getText();
  text.text(`${height > 0 ? '↑' : '↓'}${Math.abs(height)} ft`);
  text.fontFamily(font);
  text.fill(palette.badgeText || HP_COLORS.WARN);
  badge.getTag().fill(palette.badgeBg);
  badge.scale({ x: 1 / zoom, y: 1 / zoom });
  badge.position({ x: radius - text.width() / 2 / zoom, y: -text.height() / 2 / zoom });
}
