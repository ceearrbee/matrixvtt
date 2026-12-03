/**
 * EntityList - Preact replacement for the legacy `renderEntityList`
 * string-HTML path consumed by CharacterSheet.jsx / NPCSheet.jsx.
 *
 * Escape is now structural (Preact text children). Handlers wire
 * directly instead of via event-delegated `data-*` attributes.
 */
import { h } from 'preact';
import { Card } from './Card.jsx';
import { EditIcon, TrashIcon } from './icons/index.jsx';
import { getHPPercentage, getHPColor } from '../utils/format.js';
import { ENTITY_TYPES } from '../utils/constants.js';
import { charactersSignal, npcsSignal } from '../state/signals.js';
import { CardOverlays } from './entity-card-overlays.jsx';
import { SrdButton } from './TabToolbar.jsx';
import { isUnowned } from './entity/ownership.js';

export function entitySubtitle(entity, isPC) {
  const parts = isPC
    ? [entity.class_level, entity.species]
    : [entity.cr != null && entity.cr !== '' ? `CR ${entity.cr}` : null, entity.size_category];
  return parts.filter(Boolean).join(' · ');
}

function EntityCard({ ui, entity, id, type }) {
  const isPC = type === ENTITY_TYPES.PC;
  const myUserId = ui.widgetManager?.userId;
  const isClaimed = isPC && (entity.player_user_id === myUserId || entity.claimed_by_user_id === myUserId);
  // The GM assigns characters from the sheet; only players claim for themselves.
  const claimable = isPC && isUnowned(entity) && !ui.state.isGM();
  const canEdit = ui.state.canEditEntity(entity);
  const cardOverlays = ui.state.settings?.systemConfig?.character_card?.overlays;
  const hpPercent = getHPPercentage(entity);
  const hpColor = getHPColor(hpPercent);
  const subText = entitySubtitle(entity, isPC);

  // Card click selects the entity into the canonical sidebar sheet
  // (matching PartyRoster), rather than opening a popup that duplicates
  // it. The sheet is the single home for a character/NPC's full detail.
  const select = () => {
    if (isPC) ui.selectCharacterById?.(id);
    else ui.selectNPCById?.(id);
  };
  const edit = (e) => { e.stopPropagation(); isPC ? ui.showEditCharacterForm(id) : ui.showEntityForm(ENTITY_TYPES.NPC, id); };
  const del = (e) => { e.stopPropagation(); isPC ? ui.deleteCharacter(id) : ui.deleteNPC(id); };
  const claim = (e) => { e.stopPropagation(); ui.claimCharacter(id); };

  return h(Card, {
    class: `char-card${isClaimed ? ' char-card--claimed' : ''}`,
    onActivate: select,
    ariaLabel: `Select ${entity.name || (isPC ? 'character' : 'NPC')}`,
    extraProps: { [isPC ? 'data-character-card' : 'data-npc-card']: id },
  }, [
    h('div', { class: 'char-card__header' }, [
      h('div', {
        class: isPC ? 'char-card__avatar' : 'char-card__avatar char-card__avatar--npc',
      }, (entity.name ?? '').substring(0, 2).toUpperCase()),
      h('div', { class: 'char-card__info' }, [
        h('div', { class: 'char-card__name' }, [
          entity.name,
          isClaimed && h('span', { class: 'char-card__claimed-star', 'aria-label': 'Claimed by you' }, ' ★'),
        ]),
        h('div', { class: 'char-card__sub' }, subText),
        claimable && h('div', { class: 'char-card__sub char-card__free' }, 'Free to claim'),
      ]),
      claimable && h('button', {
        class: 'dbt dbt--sm', 'aria-label': `Claim ${entity.name}`, onClick: claim,
      }, 'Claim'),
      canEdit && h('button', {
        class: 'dbt dbt--compact', 'aria-label': `Edit ${entity.name}`, title: 'Edit', onClick: edit,
      }, h(EditIcon, {})),
      canEdit && h('button', {
        class: 'dbt dbt--compact', 'aria-label': `Delete ${entity.name}`, title: 'Delete',
        style: 'color: var(--color-text-danger);', onClick: del,
      }, h(TrashIcon, {})),
    ]),
    cardOverlays
      ? h(CardOverlays, { entity, overlays: cardOverlays })
      : [
          entity.hp_max != null && h('div', {
            class: 'hp-bar', role: 'meter', 'aria-label': 'Hit Points',
            'aria-valuenow': entity.hp_current, 'aria-valuemin': 0, 'aria-valuemax': entity.hp_max,
          }, h('div', { class: 'hp-bar__track' },
              h('div', { class: 'hp-bar__fill', style: `width: ${hpPercent}%; background: ${hpColor};` }))),
          entity.hp_max != null && h('div', { class: 'char-card__hp-label' }, [
            'HP: ',
            h('span', { class: 'hp-bar__value' }, `${entity.hp_current ?? 0} / ${entity.hp_max}`),
            !isPC && entity.ac != null && ` · AC ${entity.ac}`,
          ]),
        ],
  ]);
}

export function EntityList({ ui, type }) {
  const isNPC = type === ENTITY_TYPES.NPC;
  (isNPC ? npcsSignal : charactersSignal).value;
  const entries = isNPC
    ? Array.from(ui.state.npcs.entries())
    : Array.from(ui.state.characters.entries());
  const isGM = ui.state.isGM();

  if (entries.length === 0) {
    return h('div', { class: 'entity-list entity-list--empty' }, [
      h('div', { style: 'text-align:center;color:var(--color-text-tertiary);margin-bottom:var(--space-xl);' },
        `No ${isNPC ? 'NPCs' : 'characters'} yet`),
      // The wizard leads: it asks for the stats the active ruleset has,
      // three steps at a time. The blank sheet is the same job without
      // the guidance, so it stays for people who do not need it.
      !isNPC && h('div', { style: 'display:flex;gap:var(--space-md);justify-content:center;flex-wrap:wrap;' }, [
        h('button', {
          class: 'dbt btn-primary', 'data-character-wizard': true,
          onClick: () => ui.showCharacterWizard(),
        }, 'Create character'),
        h('button', {
          class: 'dbt', 'data-create-character': true,
          onClick: () => ui.showEntityForm(ENTITY_TYPES.PC),
        }, 'Blank sheet'),
      ]),
      isNPC && isGM && h('div', { style: 'display:flex;gap:var(--space-md);justify-content:center;flex-wrap:wrap;' }, [
        h('button', {
          class: 'dbt btn-primary', 'data-add-npc': true,
          onClick: () => ui.showAddNPCForm(),
        }, '+ Add NPC'),
        h(SrdButton, { ui, kind: 'monster', class: 'dbt' }),
      ]),
    ]);
  }

  const sorted = entries.slice().sort((a, b) => (a[1].name ?? '').localeCompare(b[1].name ?? ''));
  return h('div', { class: `char-list${isNPC ? ' char-list--npc' : ''}` }, [
    !isNPC && h('button', {
      class: 'dbt char-list__create', 'data-character-wizard': true,
      onClick: () => ui.showCharacterWizard(),
    }, 'Create character'),
    ...sorted.map(([id, e]) => h(EntityCard, { ui, entity: e, id, type, key: id })),
    isNPC && isGM && h('button', {
      class: 'dbt btn-primary', style: 'width:100%;margin-top:var(--space-md);', 'data-add-npc': true,
      onClick: () => ui.showAddNPCForm(),
    }, '+ Add NPC'),
    isNPC && isGM && h(SrdButton, {
      ui, kind: 'monster', label: 'Add from SRD',
      class: 'dbt', style: 'width:100%;margin-top:var(--space-md);',
    }),
  ]);
}
