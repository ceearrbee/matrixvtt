/**
 * The Yjs settings bridge must route through `applySettings` so the
 * preset gets resolved. Otherwise: GM saves settings (Settings.jsx
 * builds {system, systemConfig}), updateSettings() strips systemConfig
 * before writing to Yjs (correct - preset is resolved at read time
 * from `system`), Yjs delivers the stripped value back, the bridge
 * writes it directly to sm.settings → systemConfig stays undefined
 * forever. Every sheet section silently renders nothing because
 * sections come from `systemConfig.character_sheet.sections`.
 *
 * User symptom: Settings UI reports "D&D 5e" but the sheet shows only
 * the entity header + private notes - every other section is empty.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applySettings } from '../state/syncer-apply.js';
import { StateManager } from '../state/StateManager.js';
import { SubscriptionManager } from '../widget/SubscriptionManager.js';

describe('applySettings - preset resolution from system slug', () => {
  it('resolves systemConfig from getGameSystemPresets()[next.system] when content has only the slug', () => {
    // This is what the Yjs settings event carries - system slug only,
    // no systemConfig (updateSettings strips it before write).
    const sm = { settings: {}, activeMapId: null };
    applySettings(sm, { name: 'Room', system: 'dnd5e', grid_px: 40 });

    expect(sm.settings.system).toBe('dnd5e');
    expect(sm.settings.systemConfig, 'preset must be resolved from the slug').toBeTruthy();
    expect(sm.settings.systemConfig.character_sheet?.sections, 'character_sheet sections must be populated').toBeTruthy();
    expect(sm.settings.systemConfig.character_sheet.sections.length).toBeGreaterThan(6);
  });

  it('preserves inline systemConfig when content already has one (custom rulesets)', () => {
    const sm = { settings: {}, activeMapId: null };
    const customSystemConfig = { character_sheet: { sections: [{ kind: 'notes' }] }, attributes: [] };
    applySettings(sm, { system: 'custom', systemConfig: customSystemConfig });
    expect(sm.settings.systemConfig).toBe(customSystemConfig);
  });

  it('flags _system_missing when slug has no matching preset', () => {
    const sm = { settings: {}, activeMapId: null };
    applySettings(sm, { system: 'pathfinder' });
    expect(sm.settings.systemConfig).toBeNull();
    expect(sm.settings._system_missing).toBe('pathfinder');
  });

  it('clears _system_missing once a known slug follows an unknown one', () => {
    const sm = { settings: {}, activeMapId: null };
    applySettings(sm, { system: 'pathfinder' });
    applySettings(sm, { system: 'dnd5e' });
    expect(sm.settings.systemConfig).toBeTruthy();
    expect(sm.settings).not.toHaveProperty('_system_missing');
  });
});

function makeSm() {
  const widgetManager = {
    userId: '@gm:m',
    roomId: '!room:m',
    isWidgetStub: true,
    sendStateEvent: vi.fn().mockResolvedValue({}),
    getApi: () => null,
    init: vi.fn(),
  };
  return new StateManager(widgetManager, new SubscriptionManager());
}

describe('the real Yjs bridges', () => {
  let sm;
  beforeEach(() => { sm = makeSm(); });
  afterEach(() => {
    sm.subscriptionManager.destroy();
    sm.yjs.destroy();
  });

  it('a tombstoned initiative reads back as the empty shape', () => {
    sm.yjs.initiativeMap.set('', { active: true, round: 2, current_index: 0, order: [{ token_id: 't1' }] });
    sm.yjs.initiativeMap.set('', {});
    expect(sm.initiative).toEqual({ active: false, round: 0, current_index: 0, order: [] });
  });

  it('a live initiative passes through unchanged', () => {
    const live = { active: true, round: 3, current_index: 1, order: [{ token_id: 't1' }] };
    sm.yjs.initiativeMap.set('', live);
    expect(sm.initiative).toEqual(live);
  });

  it('settings that arrive with only a system slug get the preset resolved', () => {
    sm.yjs.settingsMap.set('', { name: 'Room', system: 'dnd5e', grid_px: 40, gm_user_ids: ['@gm:m'] });
    expect(sm.settings.system).toBe('dnd5e');
    expect(sm.settings.systemConfig?.character_sheet?.sections?.length).toBeGreaterThan(6);
  });
});
