import { h } from 'preact';
import { useState, useRef } from 'preact/hooks';

/**
 * Opens the token's context menu from the action bar, so the 500ms
 * long-press is not the only way in. The bar is docked at the bottom of
 * the map, so the menu opens above it.
 */
export function TokenMoreButton({ ui, token }) {
  const [expanded, setExpanded] = useState(false);
  const button = useRef(null);
  // The menu closes on any outside mousedown, this button included, and
  // the click that follows would open it again. A press that found the
  // menu open is the one that closes it.
  const wasOpen = useRef(false);

  const onMouseDown = () => { wasOpen.current = !!document.getElementById('token-context-menu'); };
  const onClick = (e) => {
    if (wasOpen.current) { wasOpen.current = false; return; }
    const box = e.currentTarget.getBoundingClientRect();
    const menu = ui.mapRenderer?.showTokenContextMenu?.(token, box.left, box.bottom, { above: box.top });
    if (!menu) return;
    setExpanded(true);
    menu.addEventListener('keydown', (key) => { if (key.key === 'Escape') button.current?.focus(); });
    const watch = new MutationObserver(() => {
      if (menu.isConnected) return;
      watch.disconnect();
      setExpanded(false);
    });
    watch.observe(document.body, { childList: true });
  };

  return h('button', {
    ref: button,
    type: 'button',
    class: 'dbt dbt--sm',
    'data-bar-more': '',
    'aria-haspopup': 'menu',
    'aria-expanded': String(expanded),
    'aria-label': `More actions for ${token.name || 'token'}`,
    onMouseDown,
    onClick,
  }, 'More');
}
