/**
 * The GM's map building tools, at the foot of the rail. Each waits in Add
 * until the open map has one, so a plain map keeps a short rail.
 */
import { h } from 'preact';
import { activeMapIdSignal, fogSignal, lightsSignal, pathsSignal, pinsSignal, wallsSignal } from '../../state/signals.js';
import { activeMapToolSignal } from '../../state/ui-signals.js';
import { FOG_MODES } from '../../utils/ui-constants.js';
import { pickMapTool } from '../../map/tool-groups.js';
import { FogIcon, LightIcon, PathIcon, PinIcon, PlusIcon, WallIcon } from '../icons/index.jsx';
import { ToolButton } from '../toolbar/ToolButton.jsx';
import { ToolMenu } from '../toolbar/ToolMenu.jsx';
import { useToolbarLabels } from '../toolbar-labels.js';

const TOOLS = [
  { tool: 'wall', label: 'Walls', inAdd: 'Wall or door', name: 'Wall tool (W)', Icon: WallIcon, placed: wallsSignal },
  { tool: 'light', label: 'Lights', inAdd: 'Light', name: 'Light tool (O)', Icon: LightIcon, placed: lightsSignal },
  { tool: 'pin', label: 'Pins', inAdd: 'Pin', name: 'Pin tool (I)', Icon: PinIcon, placed: pinsSignal },
  { tool: 'connect', label: 'Paths', inAdd: 'Path between pins', name: 'Connect pins tool (J)', Icon: PathIcon, placed: pathsSignal },
];

export function MapSetup({ ui, fogOpen, onFogOpen }) {
  const labels = useToolbarLabels();
  const mapId = activeMapIdSignal.value;
  const inHand = activeMapToolSignal.value;
  const fogOn = (fogSignal.value.get(mapId)?.mode ?? FOG_MODES.HIDDEN) === FOG_MODES.HIDDEN;
  const onRail = ({ tool, placed }) => tool === inHand || [...placed.value.values()].some((p) => p?.map_id === mapId);
  const addFog = async () => {
    onFogOpen(true);
    await ui.toggleFog();
  };

  const items = [
    { key: 'token', label: 'Token', title: 'Add a token, then click the map to place it', run: () => ui.beginTokenPlacement() },
    !fogOn && !fogOpen && { key: 'fog', label: 'Fog', title: 'Cover the map, then reveal it piece by piece', run: addFog },
    ...TOOLS.filter((t) => !onRail(t)).map(({ tool, inAdd, name }) => ({
      key: tool, label: inAdd, title: name, run: () => pickMapTool(ui, tool),
    })),
  ].filter(Boolean);

  return h('div', { class: 'map-setup', role: 'group', 'aria-label': 'Map setup' }, [
    (fogOn || fogOpen) && h(ToolButton, {
      key: 'fog', labels, label: 'Fog', active: fogOpen, icon: h(FogIcon, {}), 'aria-label': 'Fog', title: 'Fog',
      'aria-expanded': String(fogOpen), onClick: () => onFogOpen(!fogOpen),
    }),
    ...TOOLS.filter(onRail).map(({ tool, label, name, Icon }) => h(ToolButton, {
      key: tool, labels, label, active: tool === inHand, icon: h(Icon, {}), 'aria-label': name, title: name,
      'aria-pressed': String(tool === inHand), onClick: () => pickMapTool(ui, tool === inHand ? 'pointer' : tool),
    })),
    h(ToolMenu, {
      key: 'add', menuId: 'map-add-menu', menuLabel: 'Add to this map', items,
      button: { labels, label: 'Add', icon: h(PlusIcon, {}), 'data-tour': 'map-add', 'aria-label': 'Add to this map', title: 'Add to this map' },
    }),
  ]);
}
