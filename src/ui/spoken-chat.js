/** What the live region says for one chat message. */
import { renderWikilinks } from '../utils/wikilinks.js';

// eslint-disable-next-line vtt/no-raw-html-interpolation -- a parsed document runs nothing, and only its text is read
const textOf = (html) => new DOMParser().parseFromString(html, 'text/html').body.textContent;

/** @param {{ name: string, body: string, isPrivate?: boolean, targets?: any }} message */
export function spokenChat({ name, body, isPrivate = false, targets = {} }) {
  const text = (body ?? '').replaceAll('**', '')
    .replace(/\[\[[^[\]]+\]\]/g, (link) => textOf(renderWikilinks(link, targets.titleToId, targets.tables, targets.refs)));
  const isNamed = text.startsWith(`${name}: `) || text.startsWith(`${name} `);
  return `${isPrivate ? 'Privately, ' : ''}${isNamed ? text : `${name}: ${text}`}`;
}
