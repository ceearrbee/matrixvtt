/** The playthrough's status page, shown live beside the players and saved as the report. Pure. */

const MARK = { waiting: '·', running: '▶', passed: '✓', failed: '✗' };

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The guide's topics that no passed step used. */
export function uncovered(topics, steps) {
  const used = new Set(steps.filter((s) => s.state === 'passed').flatMap((s) => s.covers));
  return topics.filter((t) => !used.has(t.id));
}

const gallery = (pictures = []) => (pictures.length === 0 ? '' : `<div class="pictures">${pictures.map(({ file, title }) => `<figure><a href="${esc(file)}"><img loading="lazy" src="${esc(file)}" alt="${esc(title)}"></a><figcaption>${esc(title)}</figcaption></figure>`).join('')}</div>`);

/**
 * @param {{ look?: string, topics: { id: string, title: string }[], videos?: string[],
 *   steps: { name: string, who: string, covers: string[], state: string, seconds?: number, error?: string, shots?: string[],
 *     pictures?: { file: string, title: string }[] }[] }} run `videos` come with the saved report, whose pictures lie beside it
 */
export function renderStatus({ look = 'table', topics, steps, videos = [] }) {
  const title = `Playthrough, ${look === 'classic' ? 'Classic' : 'Table'} look`;
  const count = (...states) => steps.filter((s) => states.includes(s.state)).length;
  const now = steps.find((s) => s.state === 'running');
  const missing = uncovered(topics, steps);
  const rows = steps.map((s) => `<li class="${s.state}"${s === now ? ' id="now"' : ''}>
    <span>${MARK[s.state]}</span> <b>${esc(s.who)}</b> ${esc(s.name)}${s.seconds === undefined ? '' : ` <small>${s.seconds.toFixed(1)} s</small>`}
    ${s.error ? `<pre>${esc(s.error)}</pre>` : ''}
    ${(s.shots ?? []).map((src) => `<a href="${esc(src)}">${esc(src)}</a>`).join(' ')}
    ${videos.length > 0 ? gallery(s.pictures) : ''}</li>`).join('\n');
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>
    body { font: 15px/1.45 system-ui; margin: 0; background: #16191f; color: #e8e8e8; }
    header { position: sticky; top: 0; background: #232833; padding: 12px 18px; }
    h1 { font-size: 20px; margin: 0; } h2 { font-size: 16px; } main { padding: 0 18px 18px; }
    ol { padding: 0; list-style: none; } li { padding: 3px 0; } .waiting { color: #9aa3b2; }
    .running { color: #ffd479; } .passed span { color: #7fd48a; } .failed { color: #ff9b91; }
    pre { white-space: pre-wrap; font-size: 13px; margin: 4px 0 4px 20px; } a { color: #8fc1ff; }
    .pictures { display: flex; flex-wrap: wrap; gap: 10px; margin: 6px 0 14px 20px; } figure { margin: 0; } figcaption { font-size: 13px; color: #c3cad6; }
    figure img { max-width: min(100%, 420px); max-height: 420px; display: block; }
    video { width: 100%; max-width: 900px; }
  </style><header><h1>${now ? `${esc(now.who)}: ${esc(now.name)}` : title}</h1>
  ${count('passed')} passed, ${count('failed')} failed, ${count('waiting', 'running')} to go.
  Features used: ${topics.length - missing.length} of ${topics.length}.</header><main>
  <ol>${rows}</ol>
  ${videos.map((src) => `<h2>${esc(src)}</h2><video controls src="${esc(src)}"></video>`).join('\n')}
  <h2>Not played (${missing.length})</h2><p>${missing.map((t) => esc(t.title)).join(' · ')}</p></main></html>`;
}
