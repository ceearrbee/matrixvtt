/**
 * A small picture of a map for the GM's map lists. It shows what paints the
 * board: the map image, else its tile or generated layout, else a bare grid.
 */
import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { resolveBackgroundSource } from '../../map/background-source.js';
import { generatedSignature, getGeneratedCanvas } from '../../map/generators/cache.js';
import { builtinTileUrl } from '../../utils/builtin-backgrounds.js';
import { mediaSrc } from '../../utils/media-src.js';

const THUMB_CELL_PX = 14;
// Twice the 56 by 42 CSS box, so the homeserver sends a small file that stays sharp.
const THUMB_SIZE = { width: 112, height: 84 };
const tileHost = { _tokenImages: new Map() };

/** @returns {{ kind: 'image', url: string } | { kind: 'tile', url: string } | { kind: 'generated' } | { kind: 'grid' }} */
export function thumbSource(map) {
  const { fill, layers } = resolveBackgroundSource(map);
  const shown = layers.find((l) => l.visible && !l.gm_only);
  if (shown) return { kind: 'image', url: shown.image_url };
  if (fill.kind === 'tile') return { kind: 'tile', url: builtinTileUrl(fill.tile) };
  if (fill.kind === 'generated') return { kind: 'generated' };
  return { kind: 'grid' };
}

function GeneratedThumb({ map }) {
  const ref = useRef(null);
  const [tilesLoaded, setTilesLoaded] = useState(0);
  const small = { ...map, cell_px: THUMB_CELL_PX };

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    const painted = ctx && getGeneratedCanvas(tileHost, small, () => setTilesLoaded((n) => n + 1));
    if (painted) ctx.drawImage(painted, 0, 0, ref.current.width, ref.current.height);
  }, [generatedSignature(small), tilesLoaded]);

  return h('canvas', { ref, class: 'map-thumb', width: THUMB_SIZE.width, height: THUMB_SIZE.height, 'aria-hidden': 'true' });
}

export function MapThumb({ map }) {
  const source = thumbSource(map);
  if (source.kind === 'generated') return h(GeneratedThumb, { map });
  if (source.kind === 'grid') return h('span', { class: 'map-thumb map-thumb--grid', 'aria-hidden': 'true' });
  return h(ThumbImage, { url: source.url });
}

function ThumbImage({ url }) {
  const [failedUrl, setFailedUrl] = useState(null);
  if (failedUrl === url) return h('span', { class: 'map-thumb map-thumb--failed' }, 'Image failed');
  return h('img', {
    class: 'map-thumb', src: mediaSrc(url, THUMB_SIZE), alt: '', loading: 'lazy', draggable: false, onError: () => setFailedUrl(url),
  });
}
