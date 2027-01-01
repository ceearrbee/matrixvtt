/** Showcase tokens and the running fight on the Keep Entrance map. */
const ICONS = '/matrixvtt/icons/dark/';

const token = (id, map_id, sheet_id, name, type, col, row, hp, rest = {}) => ({
  id, map_id, sheet_id, name, type, col, row, size: 1, hp_current: hp[0], hp_max: hp[1],
  disposition: type === 'pc' ? 'friendly' : 'hostile', visible: true, conditions: [], owner_user_id: null, image_url: null,
  color: type === 'pc' ? '#185FA5' : '#993C1D', ...rest,
});

export const buildTokens = (users, media) => [
  token('tok-aria', 'map-keep', 'chr-aria', 'Aria', 'pc', 11, 5, [28, 40], {
    ac: 15, owner_user_id: users.player1, image_url: media.portrait, darkvision_radius: 30, facing: Math.PI / 2,
    conditions: ['invisible'], condition_durations: { invisible: 3 },
  }),
  token('tok-kael', 'map-keep', 'chr-kael', 'Kael', 'pc', 10, 6, [0, 35], {
    ac: 18, vision_radius: 30, conditions: ['unconscious', 'prone'], image_url: `${ICONS}lorc/crossed-swords.svg`,
    variants: [
      { label: 'Bloodied', image_url: `${ICONS}sbed/death-skull.svg` },
      { label: 'Defeated', image_url: `${ICONS}lorc/coffin.svg` },
    ],
  }),
  token('tok-finn', 'map-keep', 'chr-finn', 'Finn', 'pc', 9, 6, [35, 35], {
    ac: 16, vision_radius: 30, image_url: `${ICONS}lorc/holy-symbol.svg`,
    auras: [{ radius: 2, color: '#fde68a', opacity: 0.25 }, { radius: 3, color: '#4a9eff', opacity: 0.12 }],
    trackers: [{ label: 'Channel Divinity', value: 1, max: 1 }, { label: 'Holy Wards', value: 2, max: 4 }],
  }),
  token('tok-sora', 'map-keep', 'chr-sora', 'Sora', 'pc', 8, 5, [22, 36], {
    ac: 12, owner_user_id: users.player2, vision_radius: 30, elevation: 20, image_url: `${ICONS}lorc/pointy-hat.svg`,
    conditions: ['concentration'], condition_durations: { concentration: 8 },
    trackers: [{ label: 'Arcane Recovery', value: 0, max: 1 }],
  }),
  token('tok-orc-1', 'map-keep', 'npc-orc1', 'Orc Guard 1', 'npc', 13, 6, [8, 11], { ac: 13, image_url: `${ICONS}delapouite/orc-head.svg`, facing: Math.PI, turn_picture: true }),
  token('tok-orc-2', 'map-keep', 'npc-orc2', 'Orc Guard 2', 'npc', 12, 9, [3, 11], { ac: 13, image_url: `${ICONS}delapouite/orc-head.svg`, conditions: ['frightened'] }),
  token('tok-boss', 'map-keep', 'npc-boss', 'War Boss', 'npc', 13, 3, [45, 60], {
    ac: 14, size: 2, show_hp: true, aura_radius: 1, aura_color: '#ef4444', image_url: `${ICONS}delapouite/orc-head.svg`,
  }),
  token('tok-lieutenant', 'map-keep', 'npc-lt', 'Lieutenant', 'npc', 18, 5, [32, 32], { ac: 15, visible: false }),
  token('tok-ward', 'map-keep', null, 'GM ward marker', 'npc', 19, 11, [1, 1], { layer: 'gm', disposition: 'neutral' }),
  token('tok-potion', 'map-keep', null, 'Healing Potion', 'npc', 7, 10, [1, 1], {
    disposition: 'neutral', item_id: 'itm-potion-1', image_url: `${ICONS}delapouite/health-potion.svg`,
  }),
  token('tok-scout', 'map-woods', 'npc-scout', 'Goblin Scout', 'npc', 14, 6, [7, 7], { visible: false, darkvision_radius: 60 }),
  token('tok-skeleton', 'map-crypt', 'npc-skeleton', 'Skeleton', 'npc', 14, 10, [13, 13]),
  token('tok-ogre', 'map-village', null, 'Hired Ogre', 'npc', 8, 5, [59, 59], { size: 3, disposition: 'neutral' }),
  token('tok-dragon', 'map-cave', 'npc-dragon', 'Ancient Red Dragon', 'npc', 13, 9, [546, 546], {
    size: 4, image_url: `${ICONS}lorc/dragon-head.svg`,
  }),
];

const turn = (token_id, character_id, name, initiative, hp, rest = {}) => ({
  id: `init-${token_id}`, token_id, character_id, name, initiative, hp_current: hp[0], hp_max: hp[1],
  action_used: false, bonus_action_used: false, reaction_used: false, ...rest,
});

export const initiative = {
  active: true,
  round: 3,
  current_index: 0,
  order: [
    turn('tok-aria', 'chr-aria', 'Aria', 18, [28, 40]),
    turn('tok-boss', 'npc-boss', 'War Boss', 14, [45, 60]),
    turn('tok-kael', 'chr-kael', 'Kael', 12, [0, 35]),
    turn('tok-finn', 'chr-finn', 'Finn', 11, [35, 35], { action_used: true }),
    turn('tok-orc-1', 'npc-orc1', 'Orc Guard 1', 9, [8, 11], { bonus_action_used: true }),
    turn('tok-sora', 'chr-sora', 'Sora', 7, [22, 36], { reaction_used: true }),
    turn('tok-orc-2', 'npc-orc2', 'Orc Guard 2', 5, [3, 11]),
  ],
};
