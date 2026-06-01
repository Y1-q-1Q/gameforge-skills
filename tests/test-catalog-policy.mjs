#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  allowedSkillCategories,
  allowedSkillCategorySet,
  allowedSkillLicenses,
  allowedSkillLicenseSet,
} from '../scripts/catalog-policy.mjs';

const testDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(testDir);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function json(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function unique(values) {
  return new Set(values).size === values.length;
}

assert(Object.isFrozen(allowedSkillCategories), 'allowed skill category list should be frozen');
assert(Object.isFrozen(allowedSkillLicenses), 'allowed skill license list should be frozen');
assert(unique(allowedSkillCategories), 'allowed skill categories should be unique');
assert(unique(allowedSkillLicenses), 'allowed skill licenses should be unique');
assert([...allowedSkillCategories].sort().join('\n') === allowedSkillCategories.join('\n'), 'allowed skill categories should stay sorted for stable reports');
assert([...allowedSkillLicenses].sort().join('\n') === allowedSkillLicenses.join('\n'), 'allowed skill licenses should stay sorted for stable reports');

for (const category of allowedSkillCategories) {
  assert(allowedSkillCategorySet.has(category), `category set should include ${category}`);
}
for (const license of allowedSkillLicenses) {
  assert(allowedSkillLicenseSet.has(license), `license set should include ${license}`);
}
assert(!allowedSkillCategorySet.has('premium'), 'public catalog policy should not admit premium-only categories');
assert(!allowedSkillLicenseSet.has('GPL-3.0-only'), 'public catalog policy should not admit incompatible copyleft licenses');

const manifest = json(join(root, 'catalog', 'manifest.json'));
assert(
  JSON.stringify(manifest.policy.allowed_skill_categories) === JSON.stringify(allowedSkillCategories),
  'catalog manifest category policy should mirror scripts/catalog-policy.mjs',
);
assert(
  JSON.stringify(manifest.policy.allowed_skill_licenses) === JSON.stringify(allowedSkillLicenses),
  'catalog manifest license policy should mirror scripts/catalog-policy.mjs',
);

console.log(`✅ catalog policy guard passed (${allowedSkillCategories.length} categories, ${allowedSkillLicenses.length} licenses)`);
