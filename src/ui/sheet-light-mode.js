import { h } from 'preact';
import { renderSectionList, renderPrivateNotesSection } from './characterSheetSections.js';
import { tableLookOn } from './look.js';
import { inFormOrder } from './sheet-form.js';

export function usesLightSheets(settings) {
  return settings?.light_sheets === true;
}

/**
 * Sections a ruleset flags `light: true` go up front, opened even when the
 * ruleset collapses them. A ruleset that flags none returns null and keeps
 * its full sheet, so a custom ruleset never hides everything.
 */
export function splitLightSections(sections) {
  const light = sections.filter((s) => s?.light === true);
  if (light.length === 0) return null;
  return {
    light: light.map((s) => ({ ...s, collapsed: false })),
    rest: sections.filter((s) => s?.light !== true),
  };
}

export function renderSheetBody(ui, entity, sections, light) {
  const inOrder = tableLookOn() ? inFormOrder : (list) => list;
  const privateNotes = sections.some((s) => s.kind === 'notes')
    ? null
    : renderPrivateNotesSection(ui, entity);
  const split = light ? splitLightSections(sections) : null;
  if (!split) return [...renderSectionList(ui, entity, inOrder(sections)), privateNotes];
  return [
    ...renderSectionList(ui, entity, inOrder(split.light)),
    h('details', { key: '__full_sheet', class: 'sheet-full' }, [
      h('summary', { class: 'section-header' }, 'Show full sheet'),
      ...renderSectionList(ui, entity, inOrder(split.rest)),
      privateNotes,
    ]),
  ];
}
