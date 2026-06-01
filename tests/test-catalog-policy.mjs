#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  allowedSkillCategories,
  allowedSkillCategorySet,
  allowedSkillLicenses,
  allowedSkillLicenseSet,
  describeCatalogPolicy,
  disallowedSkillLicenseSet,
  disallowedSkillLicenses,
  reservedSkillCategorySet,
  reservedSkillCategories,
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
assert(Object.isFrozen(reservedSkillCategories), 'reserved skill category list should be frozen');
assert(Object.isFrozen(allowedSkillLicenses), 'allowed skill license list should be frozen');
assert(Object.isFrozen(disallowedSkillLicenses), 'disallowed skill license list should be frozen');
assert(unique(allowedSkillCategories), 'allowed skill categories should be unique');
assert(unique(reservedSkillCategories), 'reserved skill categories should be unique');
assert(unique(allowedSkillLicenses), 'allowed skill licenses should be unique');
assert(unique(disallowedSkillLicenses), 'disallowed skill licenses should be unique');
assert([...allowedSkillCategories].sort().join('\n') === allowedSkillCategories.join('\n'), 'allowed skill categories should stay sorted for stable reports');
assert([...reservedSkillCategories].sort().join('\n') === reservedSkillCategories.join('\n'), 'reserved skill categories should stay sorted for stable reports');
assert([...allowedSkillLicenses].sort().join('\n') === allowedSkillLicenses.join('\n'), 'allowed skill licenses should stay sorted for stable reports');
assert([...disallowedSkillLicenses].sort().join('\n') === disallowedSkillLicenses.join('\n'), 'disallowed skill licenses should stay sorted for stable reports');

for (const category of allowedSkillCategories) {
  assert(allowedSkillCategorySet.has(category), `category set should include ${category}`);
  assert(!reservedSkillCategorySet.has(category), `allowed category ${category} should not also be reserved`);
}
for (const category of reservedSkillCategories) {
  assert(reservedSkillCategorySet.has(category), `reserved category set should include ${category}`);
  assert(!allowedSkillCategorySet.has(category), `reserved category ${category} should not be public-allowed`);
}
for (const license of allowedSkillLicenses) {
  assert(allowedSkillLicenseSet.has(license), `license set should include ${license}`);
  assert(!disallowedSkillLicenseSet.has(license), `allowed license ${license} should not also be disallowed`);
}
for (const license of disallowedSkillLicenses) {
  assert(disallowedSkillLicenseSet.has(license), `disallowed license set should include ${license}`);
  assert(!allowedSkillLicenseSet.has(license), `disallowed license ${license} should not be public-allowed`);
}
assert(reservedSkillCategorySet.has('premium'), 'public catalog policy should explicitly reserve premium-only categories');
assert(disallowedSkillLicenseSet.has('GPL-3.0-only'), 'public catalog policy should explicitly reject incompatible copyleft licenses');

const manifest = json(join(root, 'catalog', 'manifest.json'));
const expectedPolicy = describeCatalogPolicy();
assert(
  JSON.stringify(manifest.policy) === JSON.stringify(expectedPolicy),
  'catalog manifest policy should mirror scripts/catalog-policy.mjs',
);

console.log(`✅ catalog policy guard passed (${allowedSkillCategories.length} categories, ${allowedSkillLicenses.length} licenses)`);
