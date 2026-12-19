/**
 * A room holds a VTT session once its campaign settings exist. Until then
 * it is plain chat, and other clients would show MatrixVTT events as
 * unsupported, so none are sent.
 */

const VTT_PREFIXES = ['com.vtt.', 'com.matrixvtt.'];

export function isVttEventType(type) {
  return VTT_PREFIXES.some((prefix) => String(type).startsWith(prefix));
}

/** @param {{ settingsMap?: { size: number } } | null | undefined} yjs */
export function roomCarriesVtt(yjs) {
  const settings = yjs?.settingsMap;
  if (!settings) return true;
  return settings.size > 0;
}
