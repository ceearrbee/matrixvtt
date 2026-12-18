import { renderMarkdown } from '../../utils/renderMarkdown.js';

/** Markdown as the text it reads as, for a paper too small for headings and links. */
export function plainText(markdown) {
  const html = renderMarkdown(markdown);
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text.replace(/\[\[|\]\]/g, '').trim();
}
