import { h } from 'preact';
import { useRef } from 'preact/hooks';

export function FilePickButton({ label, accept, onFile, title = undefined }) {
  const inputRef = useRef(null);
  const onChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file);
  };
  return h('span', { style: 'display:contents' }, [
    h('button', { type: 'button', class: 'dbt dbt--sm', title, onClick: () => inputRef.current.click() }, label),
    h('input', { ref: inputRef, type: 'file', accept, hidden: true, tabIndex: -1, onChange }),
  ]);
}
