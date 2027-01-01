import { h } from 'preact';
import { useState, useLayoutEffect } from 'preact/hooks';
import { TOOL_GROUPS } from '../utils/constants.js';
import { activeToolGroupSignal, activeMapToolSignal } from '../state/ui-signals.js';
import { ViewAsPlayerToggle } from './ViewAsPlayerToggle.jsx';
import { PanelIcon } from './icons/index.jsx';
import { GmSceneActions, DrawingControls } from './DrawToolbarActions.jsx';
import { MoreMenu } from './toolbar/MoreMenu.jsx';
import { useToolbarLabels } from './toolbar-labels.js';
import { toolsIn, mapToolButton, PingButton, pickClickedTool } from './toolbar/map-tool-buttons.jsx';
import { onTablistKeyDown } from './hooks/use-roving-tabindex.js';

export { TOOLS, GM_TOOLS } from './toolbar/map-tool-buttons.jsx';

// The GM group is the map-setup home: walls, lights, pins,
// plus the add-token and fog area actions rendered alongside them.
const GROUP_LABELS = Object.freeze({
  [TOOL_GROUPS.NAVIGATION]: 'Nav',
  [TOOL_GROUPS.DRAWING]:    'Draw',
  [TOOL_GROUPS.GM]:         'Map setup',
});

export function DrawToolbar({ ui }) {
  const activeTool = activeMapToolSignal.value;
  const labels = useToolbarLabels();
  const [collapsed, setCollapsed] = useState(false);
  // useEffect cleanup waits for the next paint and could undo a tool picked by then.
  useLayoutEffect(() => () => { activeMapToolSignal.value = 'pointer'; }, []);
  const onToggle = () => setCollapsed((v) => !v);

  const isGM = ui.state?.isGM?.() === true;
  const userGroup = activeToolGroupSignal.value;
  const canDraw = ui.state?.canDraw?.() !== false;
  const groupTabs = [
    TOOL_GROUPS.NAVIGATION,
    ...(canDraw ? [TOOL_GROUPS.DRAWING] : []),
    ...(isGM ? [TOOL_GROUPS.GM] : []),
  ];
  const groupOffered = groupTabs.some((g) => g === userGroup);
  const activeGroup = !groupOffered ? TOOL_GROUPS.NAVIGATION : userGroup;
  const drawing = activeGroup === TOOL_GROUPS.DRAWING;
  const switchGroup = (g) => {
    activeToolGroupSignal.value = g;
  };
  const toolButton = (t, i) => mapToolButton(t, i, { ui, activeTool, labels });

  return h('div', {
    class: `draw-toolbar map-toolbar${collapsed ? ' draw-toolbar--collapsed' : ''}${labels ? ' draw-toolbar--labelled' : ''}`,
    role: 'toolbar', 'aria-label': 'Drawing tools',
  }, [
    // A tablist may hold only tabs, so the toggle sits beside it.
    h('div', { class: 'draw-toolbar__groups' }, [
      h('div', { class: 'draw-toolbar__group-tabs', role: 'tablist', 'aria-label': 'Tool group', onKeyDown: onTablistKeyDown },
        groupTabs.map((g) => h('button', {
          key: g,
          type: 'button',
          role: 'tab',
          tabindex: g === activeGroup ? '0' : '-1',
          class: `dtb-group${g === activeGroup ? ' dtb-group--active' : ''}`,
          'data-tool-group': g,
          ...(g === TOOL_GROUPS.GM ? { 'data-tour': 'map-setup' } : {}),
          'aria-selected': String(g === activeGroup),
          'aria-disabled': 'false',
          onClick: () => switchGroup(g),
        }, GROUP_LABELS[g]))),
      h('button', {
        type: 'button',
        class: 'dtb-btn dtb-btn--toggle',
        id: 'toggle-toolbar',
        'data-tooltip': 'Toggle toolbar',
        'aria-label': 'Toggle toolbar',
        'aria-expanded': String(!collapsed),
        title: 'Toggle toolbar',
        onClick: onToggle,
      }, [
        h(PanelIcon, {}),
        h('span', { class: 'sr-only' }, 'Toggle toolbar'),
      ]),
    ]),
    h('div', { class: 'draw-toolbar__content', 'data-tour': 'map-tools', onClick: pickClickedTool(ui) }, [
      ...toolsIn(activeGroup, isGM).map(toolButton),
      h(PingButton, { key: 'ping', ui, labels }),
      isGM && h(ViewAsPlayerToggle, { labels }),
      ...(activeGroup === TOOL_GROUPS.GM ? GmSceneActions({ ui, labels }) : []),
      ...(drawing ? DrawingControls({ ui, activeTool, labels }) : []),
      h('div', { class: 'dtb-sep', role: 'separator' }),
      h(MoreMenu, { ui, group: activeGroup, labels }),
    ]),
  ]);
}
