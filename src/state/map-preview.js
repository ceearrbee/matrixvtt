import { activeMapIdSignal, roomMapIdSignal, previewMapIdSignal } from './signals.js';

function showViewedMap() {
  activeMapIdSignal.value = previewMapIdSignal.value ?? roomMapIdSignal.value;
}

export function setRoomMapId(id) {
  roomMapIdSignal.value = id;
  if (previewMapIdSignal.value === id) previewMapIdSignal.value = null;
  showViewedMap();
}

export function setPreviewMap(id) {
  previewMapIdSignal.value = id === roomMapIdSignal.value ? null : id;
  showViewedMap();
}
