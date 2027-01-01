/**
 * The Table look. Loaded on demand by useTableShell, so nothing in Classic
 * may import from this folder.
 */
// First, so that the stylesheet of an object can refine its material.
import './table-tokens.css';
import './sets/wood.css';
import './materials.css';
import './parts.css';
import './printed.css';
import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { activeMapToolSignal, debugModeSignal, fullSheetOpenSignal, oneShotMapModeSignal } from '../../state/ui-signals.js';
import { activeMapIdSignal, charactersSignal, pendingPlacementSignal, settingsSignal } from '../../state/signals.js';
import { MapStrip } from '../MapStrip.jsx';
import { useReadableNoticeSeen } from '../RoomReadableNotice.jsx';
import { ArrivalSurfaces } from '../ArrivalSurfaces.jsx';
import { FloatingDocs } from '../FloatingDoc.jsx';
import { TourHost } from '../tour/Tour.jsx';
import { guideOpenSignal } from '../guide-state.js';
import { LegacyChatPopups } from '../LegacyChatPopups.jsx';
import { DebugBar } from '../sync/DebugBar.jsx';
import { SyncProgress } from '../sync/SyncProgress.jsx';
import { PauseStrip } from '../PauseStrip.jsx';
import { AskStrip } from '../AskStrip.jsx';
import { useIsMobile } from '../useIsMobile.js';
import { useStoryPosition } from './story-position.js';
import { Letters } from './Letters.jsx';
import { CampaignPlate } from './CampaignPlate.jsx';
import { TurnCards } from './TurnCards.jsx';
import { Notebook } from './Notebook.jsx';
import { Shelf, openSheet } from './Shelf.jsx';
import { OpenedThing } from './OpenThing.jsx';
import { THING, VIEW, toolInHand } from './things.js';
import { FirstPaper } from './FirstPaper.jsx';
import { DiceRow } from './DiceRow.jsx';
import { DiceOverlay } from './DiceOverlay.jsx';
import { FogStrip } from './FogStrip.jsx';
import { FullSheet, useFullSheet } from './FullSheet.jsx';
import { isPeopleAsked } from './people-asked.js';
import { PhoneNav } from './PhoneNav.jsx';
import { PhoneDrawer } from './PhoneDrawer.jsx';
import { PhoneTurn, useTurnOnMap } from './PhoneTurn.jsx';
import { phonePane, showPane } from './phone-panes.js';
import { isPicking, seatEntity, seatSections, trackSummary } from './seat.js';
import { tableTourFor } from './guide/table-tour.js';
import { GuideHost } from './guide/GuideHost.jsx';
import { ActiveGuide } from '../guides/ActiveGuide.jsx';
import { roomHasCampaign } from '../next-steps.js';
import { isAreaLocked } from '../guides/guide-view.js';
import { TableHints } from './guide/TableHints.jsx';
import { registerOverlayCloser } from '../close-drawer.js';
import './table.css';
import './notebook.css';
import './phone.css';
import './handout.css';
import './guide/guide.css';

export function TableShell({ ui }) {
  settingsSignal.value; charactersSignal.value;
  const askedOpen = useFullSheet();
  const people = isPeopleAsked();
  const sheetOpen = askedOpen && !people;
  const phone = useIsMobile();
  const position = useStoryPosition();
  const [fogOpen, setFogOpen] = useState(false);
  useEffect(() => {
    if (!fogOpen) return undefined;
    return registerOverlayCloser(() => { setFogOpen(false); return true; });
  }, [fogOpen]);
  const [picked, setPicked] = useState(/** @type {string | null} */ (null));
  const [watching, setWatching] = useState(false);
  const hasMap = !!activeMapIdSignal.value && !!ui.state.map && !isAreaLocked(ui, 'maps');
  const isGM = ui.state.isGM();
  const mine = isGM ? null : seatEntity(ui.state);
  // The tray goes back with the map it was for, and so does the tool in hand.
  const sheetLocked = isAreaLocked(ui, 'sheet');
  // The characters wait for the privacy notice, on the shelf too.
  const [noticeSeen] = useReadableNoticeSeen(ui);
  const canPick = noticeSeen === '1';
  const picking = canPick && isPicking(ui.state, mine, watching);
  const hasCards = !isGM && (mine ? !sheetLocked : canPick && roomHasCampaign(ui.state));
  const gone = (!phone && (picked === VIEW.DICE || picked === VIEW.THINGS)) || (picked === THING.TOOLS && !hasMap) || (picked === THING.CARDS && !(mine && hasCards));
  const thing = people ? THING.PEOPLE : picking ? THING.CARDS : gone ? null : picked;
  // Putting the characters away, or taking something else, means to watch for now.
  const pick = (next) => {
    if (people) fullSheetOpenSignal.value = false;
    else if (picking) setWatching(true);
    else if (next === THING.CARDS && !mine) setWatching(false);
    setPicked(next === THING.CARDS && !mine ? null : next);
  };
  useEffect(() => (hasMap ? () => { activeMapToolSignal.value = 'pointer'; } : undefined), [hasMap]);
  // The fog controls lie over the map, where the open tray would cover them.
  const showFog = (open) => { setFogOpen(open); if (open) pick(null); };

  useTurnOnMap(ui, phone && hasMap);
  // The open tray would cover the map its tool is for.
  const tool = toolInHand(activeMapToolSignal.value) || pendingPlacementSignal.value?.kind || oneShotMapModeSignal.value?.kind;
  useEffect(() => { if (tool && picked === THING.TOOLS) setPicked(null); }, [tool]);
  // Whatever asks for People may do so from the story, so they bring the table with them.
  const pane = people ? 'table' : phonePane();
  const drawer = phone && pane === 'table' ? thing : null;
  const view = sheetOpen ? VIEW.SHEET : drawer ? (drawer === VIEW.DICE ? VIEW.DICE : VIEW.THINGS) : pane === 'book' ? VIEW.STORY : VIEW.TABLE;
  const turnTo = (next) => {
    if (next === VIEW.SHEET) {
      if (!sheetOpen) openSheet(ui);
      return;
    }
    fullSheetOpenSignal.value = false;
    showPane(next === VIEW.STORY ? 'book' : 'table');
    if (next === VIEW.DICE || next === VIEW.THINGS) pick(view === next && drawer === next ? null : next);
    else setPicked(null);
  };
  const shelf = { isGM, hasMap, hasCards, choosing: !isGM && !mine, sheetLocked, onThing: pick };
  const opened = { fogOpen, onFogOpen: showFog, onClose: () => pick(null) };
  const cards = h(TurnCards, { ui, inFolder: hasMap, key: 'turns' });

  const harm = mine ? trackSummary(seatSections(ui.state.settings?.systemConfig, mine).tracks, mine)?.label : undefined;

  const arrival = { checklist: false, tour: isGM || !!mine || watching, recap: !picking };

  return h('div', { class: 'vt-root', 'data-shell': 'table' }, [
    debugModeSignal.value ? h(DebugBar, { ui, key: 'dbg' }) : null,
    h(SyncProgress, { key: 'sync-progress' }),
    h(PauseStrip, { ui, key: 'pause' }),
    h(AskStrip, { ui, key: 'ask' }),
    h('div', {
      class: 'table-surface', key: 'main', 'data-map': String(hasMap), 'data-gm': String(isGM), 'data-story': hasMap && !phone ? position : null, 'data-pane': phone ? pane : null,
    }, [
      h(CampaignPlate, { ui, key: 'plate' }),
      !phone && h(Shelf, { ui, thing, ...shelf, key: 'shelf' }),
      phone && !hasMap && cards,
      h('div', { class: 'table-arrival', key: 'arrival' }, [
        h(ArrivalSurfaces, { ui, ...arrival, key: 'surfaces' }),
        isGM && h(FirstPaper, { ui, key: 'first' }),
        h(Letters, { ui, key: 'letters' }),
      ]),
      hasMap && h('div', { class: 'almanac-map', 'data-tour': 'middle', key: 'map' }, [
        h(MapStrip, { ui, bare: true, key: 'strip' }),
        phone && cards,
        phone && h('button', {
          key: 'fit', type: 'button', class: 'phone-fit', 'aria-label': 'Show the whole map', title: 'Show the whole map', onClick: () => ui.mapRenderer?.fitToViewport(),
        }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' }))),
        isGM && fogOpen && h(FogStrip, { ui, phone, onClose: () => setFogOpen(false), key: 'fog' }),
      ]),
      !phone && thing && h(OpenedThing, { ui, thing, ...opened, key: `thing-${thing}` }),
      h(Notebook, { ui, open: !hasMap, phone, position, key: 'book' }),
      !phone && cards,
      drawer && h(PhoneDrawer, { ui, thing: drawer, shelf, opened, key: 'drawer' }),
      phone && !drawer && !fogOpen && h(PhoneTurn, { ui, hasMap, key: 'turn' }),
      !phone && h(DiceRow, { ui, canStart: isGM && hasMap, key: 'dice' }),
      sheetOpen && h(FullSheet, { ui, phone, key: `full-sheet-${phone}` }),
    ]),
    phone && h(PhoneNav, { ui, view, locked: [sheetLocked && VIEW.SHEET, isAreaLocked(ui, 'dice') && VIEW.DICE], onView: turnTo, key: 'nav' }),
    h('div', { id: 'vtt-sr-announcements', key: 'sr', 'aria-live': 'polite', 'aria-atomic': 'true', class: 'sr-only' }),
    h('div', { id: 'vtt-sr-critical', key: 'sr-critical', 'aria-live': 'assertive', 'aria-atomic': 'true', class: 'sr-only' }),
    h(FloatingDocs, { ui, key: 'docs' }),
    h(ActiveGuide, { ui, key: 'active-guide' }),
    h(TourHost, { steps: tableTourFor({ isGM, harm, phone, hasComposer: !!ui.widgetManager?.isAppClient }), prepare: phone ? (step) => showPane(step.pane) : undefined, key: 'tour' }),
    h(TableHints, { ui, arrival, phone, hasMap, fogOpen, quiet: guideOpenSignal.value || !!thing, key: 'hints' }),
    h(GuideHost, { ui, phone, key: 'guide' }),
    h(LegacyChatPopups, { ui, key: 'popups' }),
    h(DiceOverlay, { ui, key: 'throw' }),
  ]);
}
