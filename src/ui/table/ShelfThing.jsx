/** One object of the shelf. Pointer or focus plays its movement, leaving plays it back, and it stays open while its contents are out. */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { charactersSignal, npcsSignal, pagesSignal, settingsSignal } from '../../state/signals.js';
import { logVersionSignal } from '../../state/ui-signals.js';
import { builtinIconUrl } from '../../utils/builtin-icons.js';
import { mediaSrc } from '../../utils/media-src.js';
import { prefersReducedMotion } from '../../utils/reduced-motion.js';
import { FILM, frameSpot, placesAt, stepTowards, wordTransform } from './shelf-film.js';
import { shelfWords } from './shelf-words.js';
import { THING_SIZES } from './things.js';
import places from './sets/wood.json';

/** The frame to show now, on its way to the last one or back to the first. */
function useFilm(playing) {
  const [frame, setFrame] = useState(0);
  const wanted = playing ? FILM.FRAMES - 1 : 0;
  useEffect(() => {
    if (frame === wanted) return undefined;
    if (prefersReducedMotion()) { setFrame(wanted); return undefined; }
    const timer = setTimeout(() => setFrame(stepTowards(frame, wanted)), FILM.FRAME_MS);
    return () => clearTimeout(timer);
  }, [frame, wanted]);
  return frame;
}

/** A built-in icon is stamped in the ink of the cover. An uploaded picture keeps its colours. */
function GuideIcon({ id }) {
  if (id.startsWith('mxc://')) return h('img', { class: 'shelf__icon', src: mediaSrc(id), alt: '' });
  return h('span', { class: 'shelf__icon shelf__icon--ink', style: `--icon: url("${builtinIconUrl(id)}")` });
}

function Film({ ui, id, frame }) {
  settingsSignal.value; charactersSignal.value; npcsSignal.value; pagesSignal.value; logVersionSignal.value;
  const words = shelfWords(ui, id);
  const spot = `--spot: ${frameSpot(frame)}`;
  return h('span', { class: 'shelf__film', 'aria-hidden': 'true' }, [
    h('span', { class: 'shelf__shadow', key: 'shadow', style: spot }),
    h('span', { class: 'shelf__object', key: 'object' }, [
      h('span', { class: 'shelf__frame', key: 'frame', style: spot }),
      ...Object.entries(placesAt(places[id], frame)).filter(([word]) => word in words).map(([word, place]) => h('span', {
        key: word, class: 'shelf__word', 'data-word': word, style: `transform: ${wordTransform(place)}`,
      }, word === 'icon' ? h(GuideIcon, { id: words.icon }) : h('b', null, words[word]))),
    ]),
  ]);
}

/** @param {{ ui: any, id: string, name: string, open: boolean, phone: boolean, anchor: object | null, onPress: () => void, children?: any }} props */
export function ShelfThing({ ui, id, name, open, phone, anchor, onPress, children }) {
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const frame = useFilm(!phone && (open || pointed || focused));
  const [middle, tall] = THING_SIZES[id];
  return h('button', {
    type: 'button', class: 'shelf__thing', 'data-thing': id, ...anchor, 'aria-expanded': String(open), style: `--middle: ${middle}; --tall: ${tall}`,
    onPointerEnter: () => setPointed(true),
    onPointerLeave: () => setPointed(false),
    onFocus: (e) => setFocused(e.currentTarget.matches(':focus-visible')),
    onBlur: () => setFocused(false),
    // A popup closes on any press outside it. The click would then open it again.
    onMouseDown: (e) => e.stopPropagation(),
    onClick: onPress,
  }, [
    phone ? h('span', { class: 'shelf__picture', key: 'picture', 'aria-hidden': 'true' }) : h(Film, { ui, id, frame, key: 'film' }),
    h('span', { class: 'shelf__name', key: 'name' }, name),
    children,
  ]);
}
