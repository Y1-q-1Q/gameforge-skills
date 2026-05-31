#!/usr/bin/env node
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const testDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(testDir);
const out = join(mkdtempSync(join(tmpdir(), 'gf-catalog-manifest-')), 'manifest.json');
execFileSync(process.execPath, [join(root, 'scripts/generate-catalog-manifest.mjs'), out], { cwd: tmpdir(), stdio: 'inherit' });
const manifest = JSON.parse(readFileSync(out, 'utf8'));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function frontmatter(path) {
  const body = readFileSync(path, 'utf8');
  const match = body.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`${path}: missing YAML frontmatter`);
  return match[1];
}

function block(fm, key) {
  const lines = fm.split('\n');
  const start = lines.findIndex((line) => line === `${key}:`);
  if (start < 0) return '';
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^[a-zA-Z_][\w-]*:/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

function listItems(text) {
  return [...text.matchAll(/^\s+-\s+([a-zA-Z0-9_.\/-]+)\s*(?:#.*)?$/gm)].map((m) => m[1]);
}

assert(manifest.schema === 'gameforge.skills.catalogManifest.v1', 'schema should be stable v1');

const committedManifest = JSON.parse(readFileSync(join(root, 'catalog', 'manifest.json'), 'utf8'));
assert(
  JSON.stringify(committedManifest, null, 2) === JSON.stringify(manifest, null, 2),
  'catalog/manifest.json should match scripts/generate-catalog-manifest.mjs output',
);

assert(manifest.counts.skills === manifest.skills.length, 'skill count should match entries');
assert(manifest.counts.packs === manifest.packs.length, 'pack count should match entries');
assert(manifest.skills.length >= 19, 'manifest should include the public skill catalog');
assert(manifest.packs.length >= 5, 'manifest should include pack catalog entries');

const names = manifest.skills.map((skill) => skill.name);
assert([...names].sort().join('\n') === names.join('\n'), 'skills should be sorted by name');
assert(new Set(names).size === names.length, 'skill names should be unique');
for (const skill of manifest.skills) {
  for (const key of ['name', 'version', 'description', 'engine', 'category', 'license', 'path']) {
    assert(Boolean(skill[key]), `${skill.name}: missing ${key}`);
  }
  assert(skill.path === `skills/${skill.name}`, `${skill.name}: path should match name`);
  assert(Array.isArray(skill.references) && skill.references.length > 0, `${skill.name}: expected reference list`);
}

for (const pack of manifest.packs) {
  assert(pack.path === `packs/${pack.name}`, `${pack.name}: path should match name`);
  assert(Array.isArray(pack.implemented_skills), `${pack.name}: implemented_skills should be an array`);
  assert(Array.isArray(pack.planned_skills), `${pack.name}: planned_skills should be an array`);
  assert(pack.implemented_skills.length + pack.planned_skills.length === pack.skills.length, `${pack.name}: implemented/planned partition should cover skills`);
  assert(pack.planned_skill_references && typeof pack.planned_skill_references === 'object', `${pack.name}: planned_skill_references should be present`);
  assert(Array.isArray(pack.planned_skill_references.skills), `${pack.name}: planned_skill_references.skills should be an array`);
  assert(Array.isArray(pack.planned_skill_references.install_order), `${pack.name}: planned_skill_references.install_order should be an array`);
  assert(
    pack.planned_skill_references.total === pack.planned_skill_references.skills.length + pack.planned_skill_references.install_order.length,
    `${pack.name}: planned_skill_references.total should count all planned references`,
  );

  const authoredInstallOrder = listItems(block(frontmatter(join(root, pack.path, 'PACK.md')), 'install_order'));
  assert(
    authoredInstallOrder.join(' > ') === pack.install_order.join(' > '),
    `${pack.name}: install_order should preserve authored dependency order rather than alphabetical order`,
  );
}

const plannedReferenceTotal = manifest.packs.reduce((sum, pack) => sum + pack.planned_skill_references.total, 0);
assert(manifest.counts.planned_pack_skill_references === plannedReferenceTotal, 'planned_pack_skill_references count should match per-pack totals');
assert(manifest.counts.planned_pack_skill_references === 8, 'current roadmap packs should expose the 8 soft validator warnings as machine-readable references');
assert(manifest.policy && typeof manifest.policy === 'object', 'manifest should expose machine-readable catalog policy');
assert(Array.isArray(manifest.policy.allowed_skill_categories), 'manifest should expose allowed skill categories');
assert(Array.isArray(manifest.policy.allowed_skill_licenses), 'manifest should expose allowed skill licenses');
assert(manifest.policy.allowed_skill_licenses.includes('Apache-2.0'), 'allowed skill licenses should include Apache-2.0 public catalog metadata');
assert(!manifest.policy.allowed_skill_licenses.includes('GPL-3.0-only'), 'public catalog license policy should reject incompatible copyleft metadata');
assert(manifest.policy.allowed_skill_categories.includes('architecture'), 'allowed skill categories should include public architecture skills');
assert(manifest.policy.allowed_skill_categories.includes('ui'), 'allowed skill categories should include public UI skills');
assert(!manifest.policy.allowed_skill_categories.includes('premium'), 'public skill categories should not include premium-only metadata');
assert(manifest.readiness && typeof manifest.readiness === 'object', 'manifest should expose machine-readable readiness');
assert(manifest.readiness.max_score === 100, 'readiness max_score should be 100');
assert(manifest.readiness.warning_count === manifest.counts.planned_pack_skill_references, 'readiness warning_count should mirror planned reference debt');
assert(manifest.readiness.score === 60, '8 planned references should produce current readiness score 60/100');
assert(manifest.readiness.status === 'mergeable-with-roadmap-warnings', 'current catalog should be mergeable with roadmap warnings');
assert(manifest.readiness.blocking_errors === 0, 'default catalog manifest should not report blocking errors');
assert(manifest.readiness.policy.includes('GF_STRICT_PACK_SKILLS=1'), 'readiness policy should point release lanes at strict validation');

console.log(`✅ catalog manifest smoke passed (${manifest.skills.length} skills, ${manifest.packs.length} packs)`);
