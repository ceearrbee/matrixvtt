/** What players see of a link between two maps: the two checkboxes that both forms share. */
import { h } from 'preact';

export const LINK_FIELDS = {
  shows_map: { id: 'link-shows-map', type: 'bool' },
  shows_trail: { id: 'link-shows-trail', type: 'bool' },
};

function Switch({ name, label, help, checked }) {
  const { id } = LINK_FIELDS[name];
  return h('div', { class: 'form-group' }, [
    h('label', { class: 'form-check-row' }, [
      h('input', { type: 'checkbox', id, name, defaultChecked: checked, 'aria-describedby': `${id}-help` }),
      label,
    ]),
    h('p', { id: `${id}-help`, class: 'form-hint' }, help),
  ]);
}

export function LinkSwitches({ mapLabel, showsMap = false, trail = false }) {
  return [
    h(Switch, {
      key: 'map', name: 'shows_map', label: mapLabel, checked: showsMap,
      help: 'With its name, and under its own fog. The fog only covers it: each player\'s app holds all maps.',
    }),
    h(Switch, {
      key: 'trail', name: 'shows_trail', label: 'Draw a trail between the two pins', checked: trail,
      help: 'Everyone who sees both maps sees it.',
    }),
  ];
}
