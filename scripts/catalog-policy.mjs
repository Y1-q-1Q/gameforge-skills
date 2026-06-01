export const allowedSkillCategories = Object.freeze([
  'animation',
  'architecture',
  'audio',
  'build',
  'design',
  'networking',
  'rendering',
  'testing',
  'tools',
  'ui',
]);

export const reservedSkillCategories = Object.freeze([
  'internal',
  'paid',
  'premium',
  'private',
]);

export const allowedSkillCategorySet = new Set(allowedSkillCategories);
export const reservedSkillCategorySet = new Set(reservedSkillCategories);

export const allowedSkillLicenses = Object.freeze([
  'Apache-2.0',
]);

export const disallowedSkillLicenses = Object.freeze([
  'AGPL-3.0-only',
  'GPL-3.0-only',
  'Proprietary',
  'UNLICENSED',
]);

export const allowedSkillLicenseSet = new Set(allowedSkillLicenses);
export const disallowedSkillLicenseSet = new Set(disallowedSkillLicenses);

export function describeCatalogPolicy() {
  return {
    schema: 'gameforge.skills.catalogPolicy.v1',
    allowed_skill_categories: allowedSkillCategories,
    reserved_skill_categories: reservedSkillCategories,
    allowed_skill_licenses: allowedSkillLicenses,
    disallowed_skill_licenses: disallowedSkillLicenses,
  };
}
