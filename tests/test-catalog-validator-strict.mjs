#!/usr/bin/env node
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(testDir);
const validator = join(root, 'scripts/validate-catalog-contracts.mjs');
const tempDir = mkdtempSync(join(tmpdir(), 'gf-catalog-validator-'));
const softReportPath = join(tempDir, 'soft-report.json');
const strictReportPath = join(tempDir, 'strict-report.json');
const strictCliReportPath = join(tempDir, 'strict-cli-report.json');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runValidator(env = {}, args = []) {
  return spawnSync(process.execPath, [validator, ...args], {
    cwd: '/',
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

const soft = runValidator({}, ['--report', softReportPath]);
assert(soft.status === 0, `default validation should pass, got ${soft.status}\n${soft.stdout}\n${soft.stderr}`);
assert(
  soft.stderr.includes('Catalog contract validation emitted 8 warning(s)'),
  `default validation should summarize planned-skill warnings\n${soft.stderr}`,
);
assert(
  soft.stdout.includes('Catalog contract validation passed (19 skills, 5 packs, 8 warning(s))'),
  `default validation should report warning count in pass line\n${soft.stdout}`,
);

const softReport = JSON.parse(readFileSync(softReportPath, 'utf8'));
assert(softReport.schema === 'gameforge.skills.catalogContractReport.v1', 'soft report schema should be stable v1');
assert(softReport.ok === true, 'soft report should be mergeable');
assert(softReport.mode === 'default-soft-roadmap-warnings', 'soft report should declare default mode');
assert(softReport.counts.warnings === 8, 'soft report should expose warning count');
assert(softReport.counts.errors === 0, 'soft report should expose zero blocking errors');
assert(softReport.readiness.status === 'mergeable', 'soft report should mark default lane mergeable');
assert(softReport.warnings.some((warning) => warning.includes('unity-savegame')), 'soft report should include warning details');

const strict = runValidator({ GF_STRICT_PACK_SKILLS: '1' }, ['--report', strictReportPath]);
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
const strictReport = JSON.parse(readFileSync(strictReportPath, 'utf8'));
assert(strictReport.ok === false, 'strict report should expose blocking status');
assert(strictReport.mode === 'strict-pack-skill-availability', 'strict report should declare strict mode');
assert(strictReport.counts.errors === 8, 'strict report should expose exact blocking error count');
assert(strictReport.counts.warnings === 0, 'strict report should not double-count strict failures as warnings');
assert(strictReport.readiness.status === 'blocked', 'strict report should mark release lane blocked');
assert(strictReport.errors.some((error) => error.includes('unity-gpu')), 'strict report should include error details');

const strictCli = runValidator({}, ['--strict-pack-skills', '--report', strictCliReportPath]);
assert(strictCli.status !== 0, 'strict CLI flag should fail while packs intentionally reference planned skills');
assert(
  strictCli.stderr.includes('Catalog contract validation failed with 8 error(s)'),
  `strict CLI flag should mirror GF_STRICT_PACK_SKILLS behavior
${strictCli.stderr}`,
);
const strictCliReport = JSON.parse(readFileSync(strictCliReportPath, 'utf8'));
assert(strictCliReport.ok === false, 'strict CLI report should expose blocking status');
assert(strictCliReport.mode === 'strict-pack-skill-availability', 'strict CLI report should declare strict mode');
assert(strictCliReport.counts.errors === 8, 'strict CLI report should expose exact blocking error count');

console.log('✅ catalog validator strict/soft planned-skill contract passed');
