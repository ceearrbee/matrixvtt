/**
 * dispatchMapWikilink - handles a click on a `[[map:<id>]]` wikilink.
 * The GM looks at the linked map alone; putting it down for players
 * stays a separate, deliberate action.
 *
 * `link` is the `<a>` element (already matched by class + data attr).
 * Returns true if the click was consumed.
 */
export function dispatchMapWikilink(ui, link) {
  const mapId = link.getAttribute('data-map-id');
  if (!mapId) return false;
  ui.state.previewMap(mapId);
  return true;
}
