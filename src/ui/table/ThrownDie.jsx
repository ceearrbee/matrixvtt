/** One die of a throw: a film of a grey die, tinted, with its numbers printed on the faces in every frame. */
import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { logger } from '../../utils/logger.js';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { darkInk, paint } from './dice-color.js';
import { FRAME_MS, digitsOf, facesOnDie, markTransform, moved, printed, spotOf } from './throw-film.js';

const pictureUrl = (file) => `${import.meta.env.BASE_URL}table/dice/${file}.webp`;
const loaded = new Map();

/** Fetches a throw the first time it is needed. Its card has the result, so nothing waits for this. */
export async function loadFilm(name) {
  const films = (await import('./dice-films.json')).default;
  await Promise.all([name, `${name}-shadow`].map((file) => {
    const picture = new Image();
    picture.src = pictureUrl(file);
    return picture.decode?.();
  }));
  loaded.set(name, films[name]);
}

function useFilm(name) {
  const [, setReady] = useState(loaded.has(name));
  useEffect(() => {
    if (!loaded.has(name)) loadFilm(name).then(() => setReady(true), (err) => logger.warn('Dice', 'pictures failed to load', err));
  }, [name]);
  return loaded.get(name);
}

/** The frame by the clock since the throw, so a die whose pictures come late joins the others where they are. */
function useFrame(count, order) {
  const start = useRef(performance.now() + order * 2 * FRAME_MS);
  const [now, setNow] = useState(() => performance.now());
  const last = count - 1;
  const frame = prefersReducedMotion() ? last : Math.min(last, Math.floor((now - start.current) / FRAME_MS));
  useEffect(() => {
    if (frame === last) return undefined;
    const timer = setTimeout(() => setNow(performance.now()), FRAME_MS);
    return () => clearTimeout(timer);
  }, [now, frame, last]);
  return frame;
}

function Film({ film, sides, text, order, color }) {
  const frame = useFrame(film.frames.length, order);
  if (frame < 0) return null;
  const { die, shadow, marks } = film.frames[frame];
  const faces = facesOnDie(film, sides, text);
  const dark = darkInk(color);
  const spot = spotOf(frame, film.frames.length);
  const layer = (file, box, place) => ({ '--picture': `url("${pictureUrl(file)}")`, '--box': box, '--spot': spot, transform: moved(place) });
  return [
    h('span', { key: 'shadow', class: 'throw-die__shadow', style: layer(`${film.name}-shadow`, 250, shadow) }),
    h('span', { key: 'body', class: 'throw-die__body', style: { ...layer(film.name, 164, die), '--digits': digitsOf(sides) } }, marks.map((mark, i) => h('b', {
      key: i, 'data-top': String(mark[0] === film.top), style: { '--paint': paint(mark[7], dark), transform: markTransform(mark, sides) },
    }, h('span', null, printed(sides, faces[mark[0]]))))),
  ];
}

/** @param {{ sides: string, text: string, dropped: boolean, film: string, order: number, place: { x: number, y: number }, color?: string }} props */
export function ThrownDie({ sides, text, dropped, film: name, order, place, color }) {
  const film = useFilm(name);
  return h('span', { class: 'throw-die', 'data-shows': text, 'data-dropped': String(dropped), style: { left: `${place.x}%`, top: `${place.y}%` } },
    film && h(Film, { film: { ...film, name }, sides, text, order, color }));
}
