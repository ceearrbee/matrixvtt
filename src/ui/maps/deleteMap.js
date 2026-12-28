import { h } from 'preact';
import { confirm } from '../confirm-dialogs.jsx';
import { showErrorNotification } from '../../utils/errorHandling.js';

const COUNTED = ['token', 'wall', 'light', 'pin', 'path', 'template', 'drawing'];

/** What the deletion takes with it, such as "2 tokens, 1 wall and its fog". */
function goesWithMap(state, mapId) {
  const counts = COUNTED.map((name) => {
    const n = [...(state[`${name}s`]?.values() ?? [])].filter((it) => it.map_id === mapId).length;
    return n > 0 && `${n} ${name}${n === 1 ? '' : 's'}`;
  }).filter(Boolean);
  return counts.length > 0 ? `${counts.join(', ')} and its fog` : 'its fog';
}

export function deleteMap(ui, id, onDeleted) {
  const map = ui.state.maps.get(id);
  const name = map?.name || 'this map';
  const dims = map ? ` (${map.width_cells}×${map.height_cells})` : '';
  confirm(h('span', null, [
    'Delete map ', h('strong', null, name), dims, `? This also deletes ${goesWithMap(ui.state, id)}. Character sheets stay.`,
  ]), async () => {
    try {
      await ui.state.deleteMap(id);
    } catch (err) {
      showErrorNotification(err);
      return;
    }
    onDeleted();
  }, { title: 'Delete map', confirmText: 'Delete map', confirmClass: 'dbt--danger' });
}
