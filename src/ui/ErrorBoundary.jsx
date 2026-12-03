/**
 * Preact error boundary for the standalone shell.
 *
 * Without this, any uncaught render error inside the shell blanks
 * the entire page - the user sees the loading spinner forever and
 * has no path back to a working state. The boundary catches the
 * throw, logs the error with the build version (so bug reports
 * include the deploy that failed), and renders a recovery card
 * that offers Reload and Sign out and reload. Sign out drops only the
 * session and active room, so unsent edits survive the recovery.
 *
 * Used by `StandaloneShell.jsx` to wrap the screen-router.
 */
import { Component, h } from 'preact';
import { logger } from '../utils/logger.js';
import { BUILD_VERSION } from '../utils/constants.js';
import { saveAuthSession, saveActiveRoom } from '../standalone/sessionStore.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  componentDidCatch(error, info) {
    this.setState({ error });
    logger.error('ErrorBoundary', `[v${BUILD_VERSION}] uncaught render error:`, error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const reload = () => window.location.reload();
    const reset = () => {
      try {
        sessionStorage.clear();
        saveAuthSession(null);
        saveActiveRoom(null);
      } catch { /* private mode etc. */ }
      window.location.reload();
    };

    return h(
      'div',
      {
        role: 'alert',
        style: 'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:var(--space-4xl);font-family:var(--font-headline, system-ui);',
      },
      h(
        'div',
        {
          style: 'max-width:480px;text-align:center;background:var(--color-background-secondary);color:var(--color-text-primary);padding:var(--space-4xl);border-radius:var(--border-radius-md);border:0.5px solid var(--color-border-primary);',
        },
        [
          h('h2', { style: 'margin:0 0 var(--space-xl);' }, 'Something went wrong'),
          h('p', { style: 'margin:0 0 var(--space-2xl);color:var(--color-text-secondary);' },
            'MatrixVTT hit an unexpected error and stopped rendering. Reloading usually fixes it; if not, sign out and reload. Unsent edits and notes are kept.'),
          h('p', { style: 'margin:0 0 var(--space-4xl);font-size:var(--font-size-xs);color:var(--color-text-tertiary);' },
            `Build ${BUILD_VERSION} - error: ${this.state.error?.message || 'unknown'}`),
          h('div', { style: 'display:flex;gap:var(--space-xl);justify-content:center;' }, [
            h('button', { type: 'button', class: 'dbt btn-primary', onClick: reload }, 'Reload'),
            h('button', { type: 'button', class: 'dbt', onClick: reset }, 'Sign out and reload'),
          ]),
        ],
      ),
    );
  }
}
