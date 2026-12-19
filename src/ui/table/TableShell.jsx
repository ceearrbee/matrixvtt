/**
 * The Table look. Loaded on demand by useTableShell, so nothing in Classic
 * may import from this folder.
 */
// First, so that the stylesheet of an object can refine its material.
import './table-tokens.css';
import './materials.css';
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { activeMapToolSignal, debugModeSignal } from '../../state/ui-signals.js';
import { activeMapIdSignal, charactersSignal, settingsSignal } from '../../state/signals.js';
import { MapStrip } from '../MapStrip.jsx';
import { ArrivalSurfaces } from '../ArrivalSurfaces.jsx';
import { FloatingDocs } from '../FloatingDoc.jsx';
import { TourHost } from '../tour/Tour.jsx';
import { tourRunningSignal } from '../tour/tour-state.js';
import { guideOpenSignal, guideShowingSignal } from '../guide-state.js';
import { LegacyChatPopups } from '../LegacyChatPopups.jsx';
import { DebugBar } from '../sync/DebugBar.jsx';
import { SyncProgress } from '../sync/SyncProgress.jsx';
import { useIsMobile } from '../useIsMobile.js';
import { useMediaQuery } from '../hooks/use-media-query.js';
import { Letters } from './Letters.jsx';
import { CampaignPlate } from './CampaignPlate.jsx';
import { TurnCards } from './TurnCards.jsx';
import { Notebook } from './Notebook.jsx';
import { ToolRail } from './ToolRail.jsx';
import { EdgeFolder } from './EdgeFolder.jsx';
import { FogStrip } from './FogStrip.jsx';
import { Seat } from './Seat.jsx';
import { FullSheet, useFullSheet } from './FullSheet.jsx';
import { PhoneNav } from './PhoneNav.jsx';
import { phonePane, showPane } from './phone-panes.js';
import { isPicking, seatEntity, seatSections, trackSummary } from './seat.js';
import { tableTourFor } from './guide/table-tour.js';
import { GuideHost } from './guide/GuideHost.jsx';
import { ActiveGuide } from '../guides/ActiveGuide.jsx';
import { isAreaLocked } from '../guides/guide-view.js';
import { TableHints } from './guide/TableHints.jsx';
import './table.css';
import './notebook.css';
import './table-low.css';
import './phone.css';
import './handout.css';
import './guide/guide.css';

const RESTING_TOOL = 'pointer';
// Too narrow for a map beside the notebook and a full place below it.
const MIDDLE_WIDTH = '(min-width: 769px) and (max-width: 1099px)';

export function TableShell({ ui }) {
  settingsSignal.value; charactersSignal.value;
  const sheetOpen = useFullSheet(ui);
  const phone = useIsMobile();
  const [fogOpen, setFogOpen] = useState(false);
  const middle = useMediaQuery(MIDDLE_WIDTH);
  const [picked, setPicked] = useState(/** @type {boolean | null} */ (null));
  const [watching, setWatching] = useState(false);
  const hasMap = !!activeMapIdSignal.value && !!ui.state.map && !isAreaLocked(ui, 'maps');
  const isGM = ui.state.isGM();
  const mine = isGM ? null : seatEntity(ui.state);
  // The cards to pick from need the whole front edge, so there is nothing to lower.
  const picking = isPicking(ui.state, mine, watching);
  // On a phone the screen covers the map, so it steps aside for a map tool.
  const working = phone && isGM && (fogOpen || activeMapToolSignal.value !== RESTING_TOOL);
  // Lowering hides parts the tour and the guide point at.
  const low = hasMap && !tourRunningSignal.value && !guideShowingSignal.value && !picking && ((picked ?? middle) || working);
  // A screen that steps aside for a tool comes back by itself, so it offers no button meanwhile.
  const lower = hasMap && !working && !picking ? { low, onToggle: () => setPicked(!low) } : null;

  const harm = mine ? trackSummary(seatSections(ui.state.settings?.systemConfig, mine).tracks, mine)?.label : undefined;

  const arrival = { checklist: false, tour: isGM || !!mine || watching };

  return h('div', { class: 'vt-root', 'data-shell': 'table' }, [
    debugModeSignal.value ? h(DebugBar, { ui, key: 'dbg' }) : null,
    h(SyncProgress, { key: 'sync-progress' }),
    h('div', {
      class: 'table-surface', key: 'main', 'data-map': String(hasMap), 'data-low': String(low), 'data-pane': phone ? phonePane() : null,
    }, [
      h('div', { class: 'table-edge', key: 'edge' }, [
        h(CampaignPlate, { ui, key: 'plate' }),
        hasMap && h(phone ? ToolRail : EdgeFolder, { ui, isGM, fogOpen, onFogOpen: setFogOpen, key: 'rail' }),
        h(TurnCards, { ui, inFolder: hasMap && !phone, key: 'turns' }),
        h('div', { class: 'table-arrival', key: 'arrival' }, [
          h(ArrivalSurfaces, { ui, ...arrival, key: 'surfaces' }),
          h(Letters, { ui, key: 'letters' }),
        ]),
      ]),
      hasMap && h('div', { class: 'almanac-map', 'data-tour': 'middle', key: 'map' }, [
        h(MapStrip, { ui, bare: true, key: 'strip' }),
        isGM && fogOpen && h(FogStrip, { ui, phone, onClose: () => setFogOpen(false), key: 'fog' }),
      ]),
      h(Notebook, { ui, open: !hasMap, phone, key: 'book' }),
      h(Seat, { ui, lower, phone, watching, onWatching: setWatching, key: 'seat' }),
      sheetOpen && h(FullSheet, { ui, key: 'full-sheet' }),
    ]),
    phone && h(PhoneNav, { ui, isGM, key: 'nav' }),
    h('div', { id: 'vtt-sr-announcements', key: 'sr', 'aria-live': 'polite', 'aria-atomic': 'true', class: 'sr-only' }),
    h('div', { id: 'vtt-sr-critical', key: 'sr-critical', 'aria-live': 'assertive', 'aria-atomic': 'true', class: 'sr-only' }),
    h(FloatingDocs, { ui, key: 'docs' }),
    h(ActiveGuide, { ui, key: 'active-guide' }),
    h(TourHost, { steps: tableTourFor({ isGM, harm, phone, hasComposer: !!ui.widgetManager?.isAppClient }), prepare: phone ? (step) => showPane(step.pane) : undefined, key: 'tour' }),
    h(TableHints, { ui, arrival, phone, hasMap, fogOpen, quiet: guideOpenSignal.value, key: 'hints' }),
    h(GuideHost, { ui, phone, key: 'guide' }),
    h(LegacyChatPopups, { ui, key: 'popups' }),
  ]);
}
