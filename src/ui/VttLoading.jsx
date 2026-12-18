import { h } from 'preact';

export function VttLoading({ text }) {
  return h('div', { class: 'vtt-loading' }, [
    h('div', { class: 'loading-spinner' }),
    h('p', null, text),
    h('div', { class: 'vtt-loading__bar', 'aria-hidden': 'true' },
      h('div', { class: 'vtt-loading__bar-fill' })),
  ]);
}
