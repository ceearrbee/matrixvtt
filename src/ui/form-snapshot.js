export function readFieldValues(root) {
  const fields = Array.from(root.querySelectorAll('input, textarea, select'))
    .filter((el) => !el.closest('.markdown-editor-host, [data-snapshot-skip]'));
  return fields.map((el) => {
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked ? '1' : '0';
    return el.value;
  }).join('\u0000');
}
