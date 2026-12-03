/**
 * Renders a FloatingPopup for every name open in
 * popupsSignal, picking the body from a local map. FloatingPopup portals
 * to <body>, so stacking is independent of the shell.
 */

import { h } from 'preact';
import { popupsSignal, closePopup } from '../state/popup-signals.js';
import { FloatingPopup } from './popups/FloatingPopup.jsx';
import { NotificationLog } from './NotificationLog.jsx';
import { GlobalMenu } from './GlobalMenu.jsx';

/**
 * Local body map. Keys match the names togglePopup uses from the
 * header chips; values describe the popup's title and how to render
 * its body for a given `ui`.
 */
const POPUPS = {
  notifications: {
    title: 'Notifications',
    size: 'default',
    render: (/* _ui */) => h(NotificationLog, {}),
  },
  globalMenu: {
    title: 'Menu',
    size: 'default',
    render: (ui) => h(GlobalMenu, { ui, onSelect: () => closePopup('globalMenu') }),
  },
};

/**
 * @param {{ ui: any }} props
 */
export function LegacyChatPopups({ ui }) {
  const { open } = popupsSignal.value;
  if (!open || open.size === 0) return null;

  const items = [];
  for (const name of open) {
    const spec = POPUPS[name];
    if (!spec) continue;
    items.push(h(FloatingPopup, {
      key: name,
      open: true,
      name,
      title: spec.title,
      size: spec.size,
      onClose: () => closePopup(name),
    }, spec.render(ui)));
  }
  return h('div', { class: 'legacy-chat-popups' }, items);
}
