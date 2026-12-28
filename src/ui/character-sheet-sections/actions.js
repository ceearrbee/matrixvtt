/**
 * Turn-time action sections - the play-actions surface and titled
 * action-card lists. Dispatcher lives in `../characterSheetSections.js`.
 */

import { h, Fragment } from 'preact';
import { renderMarkdown } from '../../utils/renderMarkdown.js';
import { resolveGroup } from '../play-actions/sources.js';
import { LOG_KINDS } from '../../utils/constants.js';
import { DiceIcon } from '../icons/index.jsx';
import { tableLookOn } from '../look.js';

/**
 * `play_actions` - unified turn-time action surface. Groups attacks,
 * spells, consumables, common-actions into one panel where each
 * button fires the existing handler (`_showAttackModal`, `castSpell`,
 * `consumeItem`, common-action announce).
 *
 * `source` is one of: 'character_actions' | 'spell_ids' |
 * 'inventory_consumables' | 'ruleset_common_actions'. See
 * src/ui/play-actions/sources.js.
 */
export function PlayActions({ ui, character, config }) {
  const groups = Array.isArray(config?.groups) ? config.groups : [];
  const state = ui?.state;
  const ruleset = state?.settings?.systemConfig;
  const ctx = { character, state, ruleset };

  const findTokenIdFor = (charId) => {
    if (!state?.tokens) return null;
    for (const [tid, t] of state.tokens.entries()) {
      if (t.sheet_id === charId) return tid;
    }
    return null;
  };

  // Pre-resolve each group so we know which to hide.
  const resolved = groups.map((g) => ({ config: g, items: resolveGroup(g, ctx) }));
  const nonEmpty = resolved.filter((r) => r.items.length > 0);
  if (nonEmpty.length === 0) {
    return h('section', { class: 'narrative-section', 'aria-label': config?.label ?? 'Actions' }, [
      h('div', { class: 'section-header' }, config?.label ?? 'Actions'),
      h('div', { class: 'narrative-list__empty' }, 'Nothing to do - no actions, spells, or consumables.'),
    ]);
  }

  const announceCommon = (label) => {
    const name = character?.name ?? 'Combatant';
    ui?.chat?.announceMessage?.(`${name} uses ${label}.`);
    ui?._log?.(LOG_KINDS.COMBAT, `${name} uses <b>${label}</b>.`);
  };

  // The Table look prints attacks as rows under two column heads.
  const asForm = tableLookOn();

  const renderButton = (group, item, idx) => {
    switch (group.source) {
      case 'character_actions': {
        const tid = findTokenIdFor(character?.id);
        const subtitle = item.damage ? `${item.attack_bonus != null ? '+' + item.attack_bonus + ' · ' : ''}${item.damage}` : '';
        return h('button', {
          key: `act-${idx}`,
          type: 'button',
          class: 'dbt dbt--sm',
          'aria-label': `Use ${item.name}${subtitle ? ` (${subtitle})` : ''}`,
          title: subtitle,
          disabled: !tid,
          onClick: () => tid && ui?._showAttackModal?.(tid, item),
        }, [
          h('span', { class: 'action-btn__name' }, item.name),
          ...(asForm ? [
            h('span', { class: 'form-attacks__hit' }, item.attack_bonus != null && `+${item.attack_bonus}`),
            h('span', { class: 'form-attacks__damage' }, item.damage),
            h(DiceIcon, {}),
          ] : [subtitle && h('span', { class: 'action-btn__sub' }, subtitle)]),
        ]);
      }
      case 'spell_ids': {
        const subtitle = item.level === 0 ? 'cantrip' : `level ${item.level}${item.available ? '' : ' (no slots)'}`;
        return h('button', {
          key: `sp-${item.id}`,
          type: 'button',
          class: 'dbt dbt--sm',
          'aria-label': `Cast ${item.name} (${subtitle})`,
          title: subtitle,
          disabled: !item.available,
          onClick: () => ui?.castSpell?.(item.id, character?.id),
        }, [
          h('span', { class: 'action-btn__name' }, item.name),
          h('span', { class: 'action-btn__sub' }, subtitle),
        ]);
      }
      case 'inventory_consumables': {
        const qty = Number(item.quantity ?? 1);
        return h('button', {
          key: `it-${item.id}`,
          type: 'button',
          class: 'dbt dbt--sm',
          'aria-label': `Use ${item.name} (${qty} left)`,
          title: `× ${qty}`,
          onClick: () => ui?.consumeItem?.(item.id),
        }, [
          h('span', { class: 'action-btn__name' }, item.name),
          h('span', { class: 'action-btn__sub' }, `× ${qty}`),
        ]);
      }
      case 'ruleset_common_actions': {
        return h('button', {
          key: `co-${item.label}-${idx}`,
          type: 'button',
          class: 'dbt dbt--sm dbt--ghost',
          title: item.description || '',
          'aria-label': item.label,
          onClick: () => announceCommon(item.label),
        }, item.label);
      }
      default:
        return null;
    }
  };

  const combatActive = !!ui?.state?.initiative?.active;

  return h('section', { class: 'narrative-section', 'aria-label': config?.label ?? 'Actions' }, [
    h('div', { class: 'section-header' }, config?.label ?? 'Actions'),
    ...nonEmpty.map((g) => {
      const isCommon = g.config.source === 'ruleset_common_actions';
      const buttonRow = h('div', {
        class: 'row-sm row--wrap',
        role: 'group',
        'aria-label': g.config.label,
      }, g.items.map((item, i) => renderButton(g.config, item, i)));

      if (isCommon) {
        return h('details', {
          key: g.config.label,
          class: 'narrative-group sheet-section-collapsible',
          open: combatActive,
        }, [
          h('summary', { class: 'section-header section-header--sub' }, g.config.label),
          buttonRow,
        ]);
      }

      const isAttacks = asForm && g.config.source === 'character_actions';
      const hasNumbers = isAttacks && g.items.some((item) => item.damage || item.attack_bonus != null);
      return h('div', { key: g.config.label, class: `narrative-group${isAttacks ? ' form-attacks' : ''}` }, [
        h('div', { class: `section-header section-header--sub${hasNumbers ? ' form-attacks__head' : ''}` }, [
          g.config.label, hasNumbers && h('span', null, 'To hit'), hasNumbers && h('span', null, 'Damage'),
        ]),
        buttonRow,
      ]);
    }),
  ]);
}

/**
 * Render a titled list of action cards from an arbitrary character field.
 * Default config matches the old `actions` kind (field='actions'); NPC
 * sheets use it with field='legendary_actions', 'lair_actions', 'traits'.
 */
export function ActionList({ ui, character, config }) {
  const field = config?.field ?? 'actions';
  const title = config?.title ?? 'Actions';
  const actions = Array.isArray(character[field]) ? character[field] : [];

  const isGM = ui.state?.isGM?.() === true;
  if (!isGM && actions.length === 0 && !config?.collapsed) {
    return null;
  }

  return h(Fragment, null, [
    h('div', { class: 'section-header' }, title),
    actions.length === 0
      ? h('div', { class: 'entity-subtitle entity-subtitle--none' },
          `No ${title.toLowerCase()} defined yet.`)
      : h('div', { class: 'actions-list' },
          actions.map((action, index) => renderActionCard(ui, character, field, action, index))),
  ]);
}

function renderActionCard(ui, character, field, action, index) {
  const roll = () => ui.rollNPCAction(character.id, index, field);
  const onKey = (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); roll(); }
  };
  const titleText = action.attack_bonus != null
    ? `${action.name} (+${action.attack_bonus})`
    : action.name;

  // `action.damage` is GM-authored free text - render as a text child so
  // any HTML in the string is escaped. The description goes through
  // renderMarkdown (DOMPurified) and is the only HTML-bearing piece.
  const descHtml = renderMarkdown(action.description || '');
  return h('div', {
    key: index,
    class: 'action-card', role: 'button', tabindex: 0,
    onClick: roll,
    onKeyDown: onKey,
  }, [
    h('div', { class: 'action-card__title' }, titleText),
    h('div', { class: 'action-card__body' }, [
      action.damage ? h('b', { key: 'dmg' }, action.damage) : null,
      action.damage && descHtml ? ' · ' : null,
      descHtml
        ? h('span', { key: 'desc', dangerouslySetInnerHTML: { __html: descHtml } })
        : null,
    ]),
  ]);
}
