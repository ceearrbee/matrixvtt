import { h } from 'preact';
import { previewMapIdSignal, roomMapIdSignal } from '../state/signals.js';
import { VTTError, ErrorType, showErrorNotification } from '../utils/errorHandling.js';
import { tableLookOn } from './look.js';

export function MapPreviewBanner({ ui }) {
  const previewId = previewMapIdSignal.value;
  const roomId = roomMapIdSignal.value;
  if (!previewId) return null;

  const mapName = (id) => ui.state.maps.get(id)?.name || 'Untitled';

  const showToPlayers = async () => {
    try {
      await ui.state.switchMap(previewId);
    } catch (err) {
      showErrorNotification(new VTTError(ErrorType.STATE_WRITE, 'Could not show this map to players', err));
    }
  };

  // The Table look names these as the GM screen does: Look, Put down.
  const table = tableLookOn();
  return h('div', { class: 'map-preview-banner', role: 'status' }, [
    h('span', null, `${table ? 'Looking at' : 'Previewing'} ${mapName(previewId)}. Players see ${roomId ? mapName(roomId) : 'no map'}.`),
    h('button', { type: 'button', class: 'dbt dbt--sm btn-primary', onClick: showToPlayers }, table ? 'Put down' : 'Show to players'),
    h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => ui.state.previewMap(null) }, table ? 'Stop looking' : 'Stop preview'),
  ]);
}
