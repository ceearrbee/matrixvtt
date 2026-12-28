/** The recap on arrival, until the reader puts it away. The menu keeps it. */
import { h } from 'preact';
import { focusMainRegion } from '../tour/tour-focus.js';
import { useRecap } from './recap.js';

export function RecapPaper({ ui }) {
  const { recap, read } = useRecap(ui);
  return h('section', { class: 'recap', 'aria-label': 'Last time' }, [
    h('h2', { class: 'recap__title' }, 'Last time'),
    // A long text scrolls, so the keyboard must reach it.
    h('p', { class: 'recap__text', tabIndex: 0 }, recap.text),
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => { read(recap); focusMainRegion(); } }, 'Got it'),
  ]);
}
