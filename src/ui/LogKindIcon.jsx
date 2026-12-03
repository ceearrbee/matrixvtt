import { h } from 'preact';
import { LOG_KINDS } from '../utils/constants.js';
import { DiceIcon, CombatIcon, MapsIcon, SceneIcon } from './icons/index.jsx';

const ICONS = {
  [LOG_KINDS.DICE]: DiceIcon,
  [LOG_KINDS.COMBAT]: CombatIcon,
  [LOG_KINDS.MAP]: MapsIcon,
  [LOG_KINDS.SCENE]: SceneIcon,
};

export function LogKindIcon({ kind }) {
  const Icon = ICONS[kind];
  return h('span', { class: 'log-icon', 'aria-hidden': 'true' }, Icon ? h(Icon, {}) : null);
}
