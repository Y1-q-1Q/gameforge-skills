#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(testDir);
const validator = join(root, 'scripts/validate-catalog-contracts.mjs');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runValidator(env = {}) {
  return spawnSync(process.execPath, [validator], {
    cwd: '/',
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

const soft = runValidator();
assert(soft.status === 0, `default validation should pass, got ${soft.status}\n${soft.stdout}\n${soft.stderr}`);
assert(
  soft.stderr.includes('Catalog contract validation emitted 8 warning(s)'),
  `default validation should summarize planned-skill warnings\n${soft.stderr}`,
);
assert(
  soft.stdout.includes('Catalog contract validation passed (19 skills, 5 packs, 8 warning(s))'),
  `default validation should report warning count in pass line\n${soft.stdout}`,
);

const strict = runValidator({ GF_STRICT_PACK_SKILLS: '1' });
assert(strict.status !== 0, 'strict validation should fail while packs intentionally reference planned skills');
assert(
  strict.stderr.includes('Catalog contract validation failed with 8 error(s)'),
  `strict validation should report the exact planned-skill error count\n${strict.stderr}`,
);
assert(
  strict.stderr.includes("indie-essentials-pack: pack references unavailable/planned skill 'unity-savegame'"),
  `strict validation should name unavailable pack skills\n${strict.stderr}`,
);
assert(
  strict.stderr.includes("mobile-performance-pack: install_order references unavailable/planned skill 'unity-gpu'"),
  `strict validation should include install_order planned-skill failures\n${strict.stderr}`,
);

console.log('✅ catalog validator strict/soft planned-skill contract passed');
