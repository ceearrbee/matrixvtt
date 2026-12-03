
import { h, render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { settingsSignal, initiativeSignal } from '../state/signals.js';
import {
  tablePhaseSignal, openIconRailDrawerSignal,
  debugModeSignal, layoutModeSignal, sheetPanelWidthSignal, focusModeSignal,
  companionCollapsedSignal, selectedCharacterIdSignal, selectedTokenSignal,
} from '../state/ui-signals.js';
import { UI_MODES } from '../utils/constants.js';
import { DEFAULT_SHEET_WIDTH } from '../utils/sheet-panel-size.js';
import { Header } from './Header.jsx';
import { DiceBar } from './DiceBar.jsx';
import { InitiativeBar } from './InitiativeBar.jsx';
import { YourTurnBanner } from './YourTurnBanner.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { MapStrip } from './MapStrip.jsx';
import { LogContainer } from './LogContainer.jsx';
import { LeftIndex } from './LeftIndex.jsx';
import { railFor } from './mode-registry.js';
import { MobileTabBar } from './MobileTabBar.jsx';
import { PhoneDockHandle } from './PhoneDockHandle.jsx';
import { phoneLayout } from './phone-layout.js';
import { useIsMobile } from './useIsMobile.js';
import { useKeyboardShortcuts } from './useKeyboardShortcuts.js';
import { DebugBar } from './sync/DebugBar.jsx';
import { FloatingDocs } from './FloatingDoc.jsx';
import { LegacyChatPopups } from './LegacyChatPopups.jsx';
import { SyncProgress } from './sync/SyncProgress.jsx';
import { ArrivalSurfaces } from './ArrivalSurfaces.jsx';
import { TourHost } from './tour/Tour.jsx';
import { FirstUseHints } from './FirstUseHints.jsx';
import { ensureToasterMounted } from './notifications.js';

export function App({ ui }) {
  useKeyboardShortcuts(ui);
  const isMobile = useIsMobile();
  const { dock, pane: mobilePane, expanded: dockExpanded } = phoneLayout(ui, isMobile);

  // Mount Sonner before the first toast fires so its useEffect subscription
  // is active when an initial knock notice or error arrives.
  useEffect(() => {
    ensureToasterMounted();
  }, []);

  // One-shot cleanup: the conversation-first shell retired the
  // per-room layout dichotomy, so any leftover `vtt-layout:*`
  // stamps from older builds are dead weight. Sweep them on mount.
  useEffect(() => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k?.startsWith('vtt-layout:')) localStorage.removeItem(k);
      }
    } catch { /* ETP-blocked storage; ignore */ }
  }, []);

  // Explicit signal dereference at top of render
  // so @preact/signals auto-subscribe binds App to settings and
  // initiative changes. Otherwise initiative starting/ending mid-session
  // wouldn't re-render and the hideInit calculation would stay frozen.
  settingsSignal.value;
  initiativeSignal.value;
  const phase = tablePhaseSignal.value;
  const iconRailDrawer = openIconRailDrawerSignal.value;
  const layoutMode = layoutModeSignal.value;
  const sheetWidth = sheetPanelWidthSignal.value ?? DEFAULT_SHEET_WIDTH;
  const focusMode = focusModeSignal.value;

  // Auto-expand right companion on explicit tab switch, combat activation,
  // or entity selection.
  useEffect(() => {
    if (!ui || typeof ui.switchTab !== 'function') return;
    const origSwitchTab = ui.switchTab;
    ui.switchTab = function(...args) {
      companionCollapsedSignal.value = false;
      return origSwitchTab.apply(this, args);
    };
    return () => {
      ui.switchTab = origSwitchTab;
    };
  }, [ui]);

  const selectedCharId = selectedCharacterIdSignal.value;
  const selectedTokenId = selectedTokenSignal.value;
  useEffect(() => {
    if (selectedCharId || selectedTokenId) {
      companionCollapsedSignal.value = false;
    }
  }, [selectedCharId, selectedTokenId]);

  useEffect(() => {
    if (phase === UI_MODES.COMBAT) {
      companionCollapsedSignal.value = false;
    }
  }, [phase]);

  const hideInit = !ui.state.initiative?.active && !ui.state.isGM();

  const [channelsOpen, setChannelsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const lastFocusRef = useRef(null);

  const toggleDrawer = (key) => {
    if (key === 'channels') {
      setChannelsOpen((v) => {
        if (v) {
          const t = lastFocusRef.current;
          if (t && typeof t.focus === 'function') t.focus();
          lastFocusRef.current = null;
        } else {
          lastFocusRef.current = /** @type {HTMLElement|null} */ (document.activeElement);
        }
        return !v;
      });
    } else {
      setSheetOpen((v) => {
        if (v) {
          const t = lastFocusRef.current;
          if (t && typeof t.focus === 'function') t.focus();
          lastFocusRef.current = null;
        } else {
          lastFocusRef.current = /** @type {HTMLElement|null} */ (document.activeElement);
        }
        return !v;
      });
    }
  };

  const closeDrawers = () => {
    setChannelsOpen(false);
    setSheetOpen(false);
    const t = lastFocusRef.current;
    if (t && typeof t.focus === 'function') t.focus();
    lastFocusRef.current = null;
  };

  return h('div', { class: 'vt-root', 'data-shell': 'conversation' }, [
    debugModeSignal.value ? h(DebugBar, { ui, key: 'dbg' }) : null,
    h(Header, {
      ui, key: 'hdr',
      channelsOpen, sheetOpen,
      onToggleChannels: () => toggleDrawer('channels'),
      onToggleSheet: () => toggleDrawer('sheet'),
    }),
    h(SyncProgress, { key: 'sync-progress' }),
    h('div', {
      class: 'shell', key: 'main',
      'data-no-init': hideInit ? '' : null,
      'data-channels-open': channelsOpen ? '' : null,
      'data-sheet-open': sheetOpen ? '' : null,
      'data-ui-mode': phase,
      'data-layout': layoutMode,
      'data-mobile-pane': mobilePane,
      'data-phone-dock': dock ? (dockExpanded ? 'expanded' : 'collapsed') : null,
      'data-icon-rail-open': iconRailDrawer || null,
      'data-focus': focusMode ? 'on' : null,
      'data-companion-collapsed': companionCollapsedSignal.value ? 'true' : undefined,
      style: `--sheet-panel-width: ${sheetWidth}px;`,
    }, [
      // One left-navigation mount. LeftIndex picks its own variant: the
      // always-expanded accordion, or the slim one-drawer rail on a
      // phone or under the icon layout preference.
      h('div', {
        class: 'shell__channels', key: 'channels',
        id: 'shell-channels-drawer',
      }, h(LeftIndex, { ui, key: 'left-index' })),
      h('section', { class: 'shell__chat', key: 'chat' }, [
        // First-arrival surfaces above the map, one at a time, not inside
        // it: the initiative tracker overlays the map's top edge.
        h(ArrivalSurfaces, { ui, key: 'arrival' }),
        // Map region - the "page". Active combat renders the slim
        // initiative strip across the top of the map; idle GMs get
        // the Start combat chip.
        h('div', { class: 'almanac-map', key: 'map-region', tabindex: -1, 'data-tour': 'map' }, [
          h(MapStrip, { ui, key: 'map' }),
          h(InitiativeBar, { ui, key: 'init' }),
          h(YourTurnBanner, { ui, key: 'your-turn' }),
        ]),
        // Chronicle - the chat/system feed with the composer docked at the
        // bottom. Mounted in every phase so conversation is always reachable.
        h('div', { class: 'chronicle', key: 'chronicle' }, [
          dock && mobilePane === 'map' ? h(PhoneDockHandle, { key: 'dock-handle' }) : null,
          h(LogContainer, { ui, key: 'log' }),
          h(DiceBar, { ui, key: 'dice' }),
        ]),
      ]),
      h('div', {
        class: 'shell__sheet', key: 'sheet',
        id: 'shell-sheet-drawer',
      }, h(railFor(phase), { ui })),
      h('button', {
        key: 'scrim',
        type: 'button',
        class: 'shell__scrim',
        'aria-label': 'Close drawer',
        tabindex: channelsOpen || sheetOpen ? '0' : '-1',
        onClick: closeDrawers,
      }),
      // Bottom tab bar - phone navigation; hidden on desktop via CSS.
      h(MobileTabBar, { ui, key: 'mobile-tabs' }),
      h('div', {
        id: 'vtt-sr-announcements',
        'aria-live': 'polite',
        'aria-atomic': 'true',
        class: 'sr-only',
      }),
      h('div', {
        id: 'vtt-sr-critical',
        'aria-live': 'assertive',
        'aria-atomic': 'true',
        class: 'sr-only',
      }),
    ]),
    h(FloatingDocs, { ui, key: 'floating-docs' }),
    h(TourHost, { key: 'tour' }),
    h(FirstUseHints, { ui, key: 'first-use-hints' }),
    h(LegacyChatPopups, { ui, key: 'legacy-chat-popups' }),
  ]);
}

export function mountApp(container, ui) {
  render(h(ErrorBoundary, null, h(App, { ui })), container);
}
