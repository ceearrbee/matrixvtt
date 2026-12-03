/**
 * Legacy character template reader.
 *
 * Character templates used to persist at `settings.character_templates`
 * (or inline inside `settings.systemConfig.character_templates`) before
 * templates unified into the Content Library. This reader keeps legacy
 * persisted templates visible in the Library browser without introducing
 * a second template store.
 */

export function getCharacterTemplates(settings) {
  return settings?.character_templates
    ?? settings?.systemConfig?.character_templates
    ?? [];
}
