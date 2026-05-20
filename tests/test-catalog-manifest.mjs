#!/usr/bin/env node
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const out = join(mkdtempSync(join(tmpdir(), 'gf-catalog-manifest-')), 'manifest.json');
execFileSync(process.execPath, ['scripts/generate-catalog-manifest.mjs', out], { cwd: root, stdio: 'inherit' });
const manifest = JSON.parse(readFileSync(out, 'utf8'));

function assert(condition, message) {
  if (!condition) throw new Error(message);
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
}

console.log(`✅ catalog manifest smoke passed (${manifest.skills.length} skills, ${manifest.packs.length} packs)`);
