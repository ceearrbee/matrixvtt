import { h } from 'preact';
import { confirm } from '../confirm-dialogs.jsx';
import { showErrorNotification } from '../../utils/errorHandling.js';

export function deleteMap(ui, id, onDeleted) {
  const map = ui.state.maps.get(id);
  const name = map?.name || 'this map';
  const dims = map ? ` (${map.width_cells}×${map.height_cells})` : '';
  confirm(h('span', null, ['Delete map ', h('strong', null, name), dims, '?']), async () => {
    try {
      await ui.state.deleteMap(id);
    } catch (err) {
      showErrorNotification(err);
      return;
    }
    onDeleted();
  }, { title: 'Delete map', confirmText: 'Delete map', confirmClass: 'dbt--danger' });
}
