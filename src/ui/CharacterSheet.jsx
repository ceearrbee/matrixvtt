/**
 * PC sheet tab. Header + ownership controls are
 * fixed; the body is composed from `ruleset.character_sheet.sections[]`
 * via the section dispatcher.
 */

import { h } from 'preact';
import { EditIcon, MapsIcon, PersonIcon } from './icons/index.jsx';
import { charactersSignal, tokensSignal, settingsSignal, roomMembersSignal } from '../state/signals.js';
import {
  selectedCharacterIdSignal, selectedTokenSignal, tablePhaseSignal,
} from '../state/ui-signals.js';
import { renderSheetBody, usesLightSheets } from './sheet-light-mode.js';
import { ENTITY_TYPES, LIBRARY_KIND } from '../utils/constants.js';
import { CharacterSwitcher } from './CharacterSwitcher.jsx';
import { SheetHeader } from './SheetHeader.jsx';
import { EntityList } from './EntityList.jsx';
import { SheetMissingSectionsWarning } from './sheet-missing-sections.jsx';
import { SaveToLibraryButton } from './library/SaveToLibraryButton.jsx';
import { ActAsButton } from './ActAsButton.jsx';
import { isUnowned } from './entity/ownership.js';
import { TokenHistory } from './TokenHistory.jsx';
import { AwardXp } from './AwardXp.jsx';

function Ownership({ ui, character, isGM, myUserId }) {
  const mine = character.player_user_id === myUserId || character.claimed_by_user_id === myUserId;
  const claimed = character.player_user_id || character.claimed_by_user_id;
  const assignPicker = isGM && h('div', { class: 'npc-control' }, [
    h('label', { class: 'npc-control__label', for: 'pc-owner-select' }, 'Assign to player'),
    h('select', {
      id: 'pc-owner-select',
      class: 'form-select npc-control__select',
      'data-pc-owner': character.id,
      value: claimed ?? '',
      'aria-label': `Assign owner of ${character.name}`,
      onChange: (e) => {
        const v = e.target.value;
        ui.assignCharacterOwner?.(character.id, v || null);
      },
    }, [
      h('option', { value: '' }, 'Unassigned'),
      ...(ui.state?.roomMembers ?? []).map((m) =>
        h('option', { key: m.userId, value: m.userId }, m.displayname || m.userId)),
    ]),
  ]);

  let claimBlock = null;
  if ((mine || isGM) && claimed) {
    claimBlock = h('div', { class: 'section-header section-header--split' }, [
      h('span', null, mine ? 'Your character' : `Claimed by ${claimed}`),
      h('button', {
        class: 'dbt dbt--sm', style: 'font-size:var(--font-size-xs);',
        'aria-label': 'Release character', title: 'Release character ownership',
        onClick: () => ui.unclaimCharacter(character.id),
      }, 'Release'),
    ]);
  } else if (claimed) {
    claimBlock = h('div', { style: 'display:contents' }, [
      h('div', { class: 'section-header' }, 'Claimed By'),
      h('div', { class: 'entity-subtitle' }, claimed),
    ]);
  }

  return assignPicker
    ? h('div', null, [claimBlock, assignPicker])
    : claimBlock;
}

export function CharacterSheet({ ui }) {
  // Read signals so @preact/signals auto-subscribes this component to
  // character / token / selection / settings changes; any subsequent
  // write to those signals (directly or via the Yjs bridge) triggers a
  // rerender. settingsSignal is dereferenced explicitly so a future
  // refactor of `ui.state.settings` to a non-getter doesn't silently
  // break section rerenders when a ruleset arrives post-mount.
  // tablePhaseSignal must be dereferenced HERE - renderSectionList reads it
  // internally to decide section layout by phase, but that's a non-component
  // helper so its read doesn't subscribe us.
  // Without this line, a phase change updates the signal but the sheet
  // stays in the prior layout.
  charactersSignal.value; tokensSignal.value; selectedCharacterIdSignal.value; selectedTokenSignal.value; settingsSignal.value; tablePhaseSignal.value; roomMembersSignal.value;
  const character = ui.state.getCurrentCharacter();
  const isGM = ui.state.isGM();
  const myUserId = ui.widgetManager?.userId;

  if (!character) {
    return h('div', { class: 'char-sheet-empty' }, [
      h(CharacterSwitcher, { ui }),
      h(EntityList, { ui, type: ENTITY_TYPES.PC }),
    ]);
  }

  const canEdit = typeof ui.state?.canEditEntity === 'function'
    ? ui.state.canEditEntity(character)
    : (ui.state?.isGM?.() ?? false);
  const systemConfig = ui.state?.settings?.systemConfig;
  const rulesetLoaded = !!systemConfig && Object.keys(systemConfig).length > 0;
  const sectionsRaw = systemConfig?.character_sheet?.sections;
  const sections = Array.isArray(sectionsRaw) ? sectionsRaw : [];
  const showMissingWarning = rulesetLoaded && sections.length === 0;

  return h('div', { class: 'char-sheet', 'data-entity-id': character.id }, [
    h(CharacterSwitcher, { ui }),
    h(SheetHeader, {
      variant: 'pc',
      name: character.name,
      facts: [{ label: 'Class and level', value: character.class_level }, { label: 'Species', value: character.species }],
      imageUrl: character.image_url,
      actions: [
        isUnowned(character) && !isGM && h('button', {
          class: 'dbt dbt--sm btn-primary',
          'aria-label': 'Claim this character', title: 'Claim character to take ownership',
          onClick: () => ui.claimCharacter(character.id),
        }, [h(PersonIcon, {}), 'Claim']),
        isGM && !isUnowned(character) && h('button', {
          class: 'dbt dbt--sm', title: `Ask ${character.name} for a roll`, onClick: () => ui.askForRoll(character.id),
        }, 'Ask for a roll'),
        canEdit && systemConfig?.rest_label && h('button', {
          class: 'dbt dbt--sm', title: 'Restore what this system refills at rest',
          onClick: () => ui.applyRest(),
        }, systemConfig.rest_label),
        canEdit && h('button', {
          class: 'dbt dbt--sm', 'aria-label': 'Edit character', title: 'Edit character',
          onClick: () => ui.showEditCharacterForm(character.id),
        }, [h(EditIcon, {}), 'Edit']),
        isGM && !ui.state.hasTokenForSheet(character.id) && h('button', {
          class: 'dbt dbt--sm', 'aria-label': 'Place on map', title: 'Place token on map',
          onClick: () => ui.placeSheetOnMap(character.id, ENTITY_TYPES.PC),
        }, [h(MapsIcon, {}), 'Place']),
      ],
      more: [
        h(ActAsButton, { ui, sheetId: character.id }),
        canEdit && h(SaveToLibraryButton, {
          ui, kind: LIBRARY_KIND.CHARACTER, entity: character, compact: false, label: 'Library',
        }),
      ],
    }),
    showMissingWarning && h(SheetMissingSectionsWarning, { entityKind: 'pc' }),
    ...renderSheetBody(ui, character, sections, usesLightSheets(ui.state?.settings)),
    isGM && systemConfig?.progression?.type === 'levels_xp' && h(AwardXp, { key: '__award_xp', ui, character }),
    h(TokenHistory, { key: '__token_history', ui, sheetId: character.id }),
    h(Ownership, { ui, character, isGM, myUserId }),
  ]);
}
