/** A handout for you alone lies folded on the table until you open it. The journal keeps it. */
import { h } from 'preact';
import { useEffect } from 'preact/hooks';
import { handoutsSignal } from '../../state/signals.js';
import { openDocsSignal } from '../../state/ui-signals.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { isGivenTo } from '../handout-readers.js';
import { useStorageSubscription } from '../hooks/use-storage.js';
import { isAreaLocked } from '../guides/guide-view.js';

const readIds = (raw) => (raw ? raw.split(',') : []);
const writeIds = (ids) => ids.join(',');

/** The handouts given to this user that are still folded, and the record of the opened ones. */
export function useLetters(ui) {
  const { userId = null, roomId = '' } = ui.widgetManager ?? {};
  const [opened, setOpened] = useStorageSubscription(`${STORAGE_KEYS.LETTERS_OPENED}:${roomId}`, { userId, parse: readIds, serialize: writeIds });
  const handouts = [...handoutsSignal.value].filter(([, handout]) => handout);
  const letters = handouts.filter(([id, handout]) => isGivenTo(handout, userId) && !opened.includes(id));
  return { userId, opened, setOpened, handouts, letters };
}

/** `limit` shows only the newest letters, with a count of the rest, where a stack would crowd the screen. */
export function Letters({ ui, limit = Infinity }) {
  const { userId, opened, setOpened, handouts, letters } = useLetters(ui);
  const reading = letters.map(([id]) => id).filter((id) => openDocsSignal.value.some((d) => d.kind === 'handout' && d.id === id));
  // A letter taken back and given again folds again. A handout not loaded yet is not taken back.
  const takenBack = handouts.filter(([id, handout]) => opened.includes(id) && !isGivenTo(handout, userId)).map(([id]) => id);

  useEffect(() => {
    if (reading.length === 0 && takenBack.length === 0) return;
    setOpened([...opened.filter((id) => !takenBack.includes(id)), ...reading]);
  }, [reading.join(), takenBack.join()]);

  if (isAreaLocked(ui, 'handouts')) return null;
  const shown = letters.slice(-limit);
  return h('div', { class: 'letters', 'aria-live': 'polite' }, [
    ...shown.map(([id, { title }]) => h('button', {
      key: id, type: 'button', class: 'letter', onClick: () => ui.openDoc('handout', id),
    }, [
      h('b', { class: 'letter__title' }, title || 'Untitled handout'),
      h('span', { class: 'letter__from' }, 'From the GM, for you alone'),
    ])),
    shown.length < letters.length && h('span', { key: 'more', class: 'letters__more' }, `and ${letters.length - shown.length} more`),
  ]);
}
