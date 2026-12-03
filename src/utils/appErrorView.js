import { esc } from './domHelpers.js';

/**
 * Render a fatal application error into the provided mount element.
 * Accepts a plain string, or a structured `{title, lines, hint, details,
 * actionLabel}` shape; `details` sits behind a closed disclosure, and
 * `actionLabel` renames the button (null drops it). Every part is escaped
 * individually - markup never rides in the data.
 *
 * @param {HTMLElement | null} app
 * @param {string | {title: string, lines?: string[], hint?: string, details?: string, actionLabel?: string | null}} message
 * @param {() => void} [onReload]
 */
export function renderFatalError(app, message, onReload = () => window.location.reload()) {
  if (!app) return;
  const shape = typeof message === 'string' ? { title: 'Something went wrong', hint: message } : message;
  // eslint-disable-next-line vtt/no-raw-html-interpolation -- _getErrorHtml escapes every detail line with esc()
  app.innerHTML = _getErrorHtml(shape);
  app.querySelector('[data-reload-app]')?.addEventListener('click', onReload);
}

const WRAP_STYLE = 'display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100dvh; padding: var(--space-3xl); text-align: center;';
const TEXT_STYLE = 'color: var(--color-text-secondary); max-width: 500px;';

function _getErrorHtml({ title, lines = [], hint = '', details = '', actionLabel = 'Try again' }) {
  const items = lines
    .map((line) => `<li style="font-family: var(--font-mono, monospace); font-size: var(--font-size-xs);">${esc(line)}</li>`)
    .join('');
  return `
    <div style="${WRAP_STYLE}">
      <h2 style="margin-bottom: var(--space-xl);">${esc(title)}</h2>
      ${items ? `<ul style="text-align: left; margin: var(--space-xl) 0; ${TEXT_STYLE}">${items}</ul>` : ''}
      ${hint ? `<p style="${TEXT_STYLE}">${esc(hint)}</p>` : ''}
      ${actionLabel ? `<button type="button" class="dbt btn-primary" data-reload-app style="margin-top: var(--space-3xl);">${esc(actionLabel)}</button>` : ''}
      ${details ? `<details style="margin-top: var(--space-2xl); text-align: left; ${TEXT_STYLE}"><summary>Details</summary><pre style="white-space: pre-wrap; font-size: var(--font-size-xs);">${esc(details)}</pre></details>` : ''}
    </div>
  `;
}
