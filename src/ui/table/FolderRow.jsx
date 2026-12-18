/** One line on the folder's sheet: a button with its words, and a key hint where there is one. */
import { h } from 'preact';

/** @param {{ label: any, hint?: string, danger?: boolean, class?: string, [attr: string]: any }} props */
export function FolderRow({ label, hint, danger = false, class: extra, ...attrs }) {
  const classes = ['folder-row', danger && 'folder-row--danger', extra];
  return h('button', { type: 'button', ...attrs, class: classes.filter(Boolean).join(' ') }, [
    label,
    hint && h('kbd', { class: 'folder-row__key' }, hint),
  ]);
}
