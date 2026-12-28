/**
 * GMTab - GM-only modal panel. Owns sub-navigation across the GM tools
 * (Tables, Clocks, Adventures, Environment, Damage Log). Opened from the header `GM` button
 * via `openGMPanelModal`. Backup lives in Settings, bulk heal and clear
 * conditions in the command palette.
 */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Modal } from './Modal.jsx';
import { openModal } from './modal-host.js';
import { MODAL_WIDTHS } from '../utils/ui-constants.js';
import { logger } from '../utils/logger.js';
import { plSplitFailedSignal } from '../state/ui-signals.js';
import { ensurePlayerPowerLevels } from './setup-persistence.js';
import { TablesPanel } from './gm/panels/TablesPanel.jsx';
import { ClocksPanel } from './gm/panels/ClocksPanel.jsx';
import { GuidesPanel } from './gm/panels/GuidesPanel.jsx';
import { EnvironmentPanel } from './gm/panels/EnvironmentPanel.jsx';
import { DamageLogPanel } from './gm/panels/DamageLogPanel.jsx';
import { DiceIcon, ClockIcon, BookIcon, EnvironmentIcon, DamageIcon } from './icons/index.jsx';
import { onTablistKeyDown } from './hooks/use-roving-tabindex.js';

/** @type {Array<{ id: string, label: string, Icon: any, Component: (props: { ui: any, onClose?: () => void }) => any }>} */
const SUBNAV = [
  { id: 'tables', label: 'Tables', Icon: DiceIcon, Component: TablesPanel },
  { id: 'clocks', label: 'Clocks', Icon: ClockIcon, Component: ClocksPanel },
  { id: 'guides', label: 'Adventures', Icon: BookIcon, Component: GuidesPanel },
  { id: 'env', label: 'Environment', Icon: EnvironmentIcon, Component: EnvironmentPanel },
  { id: 'damage', label: 'Damage log', Icon: DamageIcon, Component: DamageLogPanel },
];

function SubNavButton({ entry, active, onClick }) {
  return h(
    'button',
    {
      id: `gm-tab-${entry.id}`,
      type: 'button',
      role: 'tab',
      tabindex: active ? '0' : '-1',
      class: `dbt dbt--sm gm-subnav__btn${active ? ' gm-subnav__btn--active' : ''}`,
      'data-gm-subnav-id': entry.id,
      'aria-selected': String(active),
      'aria-controls': 'gm-tabpanel',
      'aria-label': `Show ${entry.label}`,
      title: entry.label,
      onClick,
      style: active ? 'font-weight:600;' : '',
    },
    [h('span', { 'aria-hidden': 'true', style: 'margin-right:var(--space-xs);' }, h(entry.Icon, {})), entry.label]
  );
}

export function PlSplitWarning({ ui }) {
  const gmIds = plSplitFailedSignal.value;
  if (!gmIds) return null;
  return h('div', {
    class: 'gm-pl-warning',
    role: 'alert',
    style: 'display:flex;align-items:center;gap:var(--space-md);padding:var(--space-md);margin:var(--space-md);' +
      'background:var(--color-background-warning);border:0.5px solid var(--color-border-warning);' +
      'border-radius:var(--border-radius-sm);color:var(--color-text-warning);font-size:var(--font-size-xs);',
  }, [
    h('span', { style: 'flex:1;' },
      'Player permissions were not applied: players may not be able to edit tokens or characters.'),
    h('button', {
      type: 'button', class: 'dbt dbt--sm',
      onClick: () => ensurePlayerPowerLevels(ui, gmIds),
    }, 'Retry'),
  ]);
}

/** The section used last, so the next opening starts there. */
let lastSection = 'tables';

export function GMTab({ ui, onClose }) {
  const [active, setActive] = useState(lastSection);

  if (!ui.state.isGM()) return null;

  const entry = SUBNAV.find(e => e.id === active) ?? SUBNAV[0];
  const Panel = entry.Component;

  return h('div', { class: 'gm-tab' }, [
    h(PlSplitWarning, { ui }),
    h(
      'div',
      {
        class: 'gm-subnav',
        'data-gm-subnav': true,
        role: 'tablist',
        'aria-label': 'GM tool sections',
        onKeyDown: onTablistKeyDown,
        style:
          'display:flex;flex-wrap:wrap;gap:var(--space-xs);padding:var(--space-md);border-bottom:0.5px solid var(--color-border-primary);',
      },
      SUBNAV.map(e =>
        h(SubNavButton, {
          key: e.id,
          entry: e,
          active: e.id === active,
          onClick: () => { lastSection = e.id; setActive(e.id); },
        })
      )
    ),
    h('div', { id: 'gm-tabpanel', class: 'gm-tab__body', role: 'tabpanel', 'aria-labelledby': `gm-tab-${entry.id}` }, h(Panel, { ui, onClose })),
  ]);
}

export function openGMPanelModal(ui) {
  if (!ui.state.isGM()) {
    logger.error('UI', 'Permission denied - only GM can access GM tools');
    ui._toast?.('Only the GM can access GM tools', 'error');
    return;
  }
  openModal((close) =>
    h(Modal, { id: 'gm-panel-modal', title: 'GM tools', maxWidth: MODAL_WIDTHS.LARGE, onClose: close },
      h(GMTab, { ui, onClose: close }),
    ),
  );
}
