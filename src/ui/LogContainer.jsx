/**
 * Centre-column messages surface.
 *
 * Reads the active channel from `activeChannelSignal` (driven by
 * ChannelsRail) and renders the matching view:
 *   - 'live'      → chronological LogPanel
 *   - 'scene:*'   → ScenesForum (forum view of scene threads)
 *   - 'notes:*'   → fall through to LogPanel (the rail's note rows
 *                   open FloatingDocs directly; the centre stays on
 *                   the chronological log)
 *
 * While the GM has a wall, light, pin or fog tool active the surface
 * folds to a "Show log" strip (see log-collapse.js), unless the shell
 * passes `fold: false`.
 *
 * The internal live/scenes sub-tabs the previous incarnation owned
 * have been retired - channel selection lives in the rail now, so this
 * surface carries no tab roles of its own.
 */

import { h } from 'preact';
import { LogPanel } from './LogPanel.jsx';
import { ScenesForum } from './ScenesForum.jsx';
import { activeChannelSignal } from '../state/ui-signals.js';
import { CHANNEL_KEYS } from '../utils/constants.js';
import { useLogCollapse } from './use-log-collapse.js';
import { showLog } from './log-collapse.js';

export function LogContainer({ ui, fold = true, move = undefined }) {
  const { collapsed, tool, rootRef, stripRef, contentRef, unread, settledUnread } = useLogCollapse(ui, fold);
  const channel = activeChannelSignal.value || CHANNEL_KEYS.LIVE;
  const isScene = typeof channel === 'string' && channel.startsWith(CHANNEL_KEYS.SCENE_PREFIX);
  return h('div', {
    class: 'log-container', 'data-channel': channel, ref: rootRef,
    'data-collapsed': collapsed ? 'true' : undefined,
  }, collapsed
    ? [
        h('button', {
          key: 'strip', type: 'button', class: 'log-strip', ref: stripRef,
          'aria-expanded': 'false', onClick: () => showLog(tool),
          'aria-label': unread > 0 ? `Show log, ${unread} new` : undefined,
        }, [
          'Show log',
          unread > 0 && h('span', { class: 'log-strip__count' }, `${unread} new`),
        ]),
        h('span', { key: 'live', class: 'sr-only log-strip__unread-live', 'aria-live': 'polite' },
          settledUnread > 0 ? `${settledUnread} new log ${settledUnread === 1 ? 'entry' : 'entries'}` : ''),
      ]
    : h('div', { class: 'log-container__content', ref: contentRef, tabindex: -1 },
        isScene && h('button', {
          key: 'back', type: 'button', class: 'dbt dbt--sm log-container__back',
          onClick: () => {
            contentRef.current?.focus();
            activeChannelSignal.value = CHANNEL_KEYS.LIVE;
          },
        }, 'Back to the whole story'),
        isScene ? h(ScenesForum, { ui, key: 'scenes' }) : h(LogPanel, { ui, move, key: 'live' })));
}
