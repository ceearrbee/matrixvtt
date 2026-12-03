export function systemConfigFor(selected, settings, presets) {
  if (selected === settings.system && settings.systemConfig) return settings.systemConfig;
  return presets[selected];
}

export function rulesetOptions(presets, settings) {
  if (settings.system in presets || !settings.systemConfig) return presets;
  return { [settings.system]: settings.systemConfig, ...presets };
}
