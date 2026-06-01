#!/usr/bin/env node
import { mkdtempSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs';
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
const warningBudgetPassReportPath = join(tempDir, 'warning-budget-pass-report.json');
const warningBudgetFailReportPath = join(tempDir, 'warning-budget-fail-report.json');
const categoryFixturePath = join(root, 'skills/unity-ui/SKILL.md');
const categoryFixtureBackupPath = join(tempDir, 'unity-ui-SKILL.md.bak');
const duplicatePackFixturePath = join(root, 'packs/unity-performance-starter/PACK.md');
const duplicatePackFixtureBackupPath = join(tempDir, 'unity-performance-starter-PACK.md.bak');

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
assert(Array.isArray(softReport.warning_details), 'soft report should expose machine-readable warning details');
assert(softReport.warning_details.length === 8, 'soft report should expose one warning detail per soft warning');
assert(softReport.policy.schema === 'gameforge.skills.catalogPolicy.v1', 'soft report should expose catalog policy schema');
assert(Array.isArray(softReport.policy.allowed_skill_categories), 'soft report should expose allowed skill categories policy');
assert(softReport.policy.allowed_skill_categories.includes('networking'), 'soft report should include networking in category policy snapshot');
assert(Array.isArray(softReport.policy.reserved_skill_categories), 'soft report should expose reserved skill categories policy');
assert(softReport.policy.reserved_skill_categories.includes('premium'), 'soft report should reserve premium categories for non-public lanes');
assert(Array.isArray(softReport.policy.allowed_skill_licenses), 'soft report should expose allowed skill licenses policy');
assert(softReport.policy.allowed_skill_licenses.includes('Apache-2.0'), 'soft report should include Apache-2.0 in license policy snapshot');
assert(Array.isArray(softReport.policy.disallowed_skill_licenses), 'soft report should expose disallowed skill licenses policy');
assert(softReport.policy.disallowed_skill_licenses.includes('GPL-3.0-only'), 'soft report should expose incompatible license denylist');
assert(
  softReport.warning_details.some((warning) => warning.type === 'planned-pack-skill' && warning.pack === 'indie-essentials-pack' && warning.field === 'skills' && warning.skill === 'unity-savegame'),
  'soft report should expose structured planned-skill warning metadata',
);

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
assert(Array.isArray(strictReport.warning_details), 'strict report should expose warning_details array');
assert(strictReport.warning_details.length === 0, 'strict report should not emit warning details for strict failures');
assert(strictReport.readiness.status === 'blocked', 'strict report should mark release lane blocked');
assert(strictReport.errors.some((error) => error.includes('unity-gpu')), 'strict report should include error details');
assert(strictReport.policy.allowed_skill_licenses.length === 1, 'strict report should expose the same public license policy snapshot');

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

const warningBudgetPass = runValidator({}, ['--max-warnings=8', '--report', warningBudgetPassReportPath]);
assert(
  warningBudgetPass.status === 0,
  `warning budget equal to current planned-skill warnings should pass\n${warningBudgetPass.stdout}\n${warningBudgetPass.stderr}`,
);
assert(
  warningBudgetPass.stdout.includes('Catalog contract validation passed (19 skills, 5 packs, 8 warning(s))'),
  `warning budget pass should keep normal success output\n${warningBudgetPass.stdout}`,
);
const warningBudgetPassReport = JSON.parse(readFileSync(warningBudgetPassReportPath, 'utf8'));
assert(warningBudgetPassReport.ok === true, 'passing warning budget report should remain mergeable');
assert(warningBudgetPassReport.readiness.warning_budget.max_warnings === 8, 'passing warning budget report should record max warnings');
assert(warningBudgetPassReport.readiness.warning_budget.within_budget === true, 'passing warning budget report should mark budget within limit');

const warningBudgetFail = runValidator({}, ['--max-warnings', '7', '--report', warningBudgetFailReportPath]);
assert(warningBudgetFail.status !== 0, 'warning budget below current planned-skill warnings should fail');
assert(
  warningBudgetFail.stderr.includes('catalog warnings exceed budget: 8 warning(s) > max 7'),
  `warning budget failure should explain the budget breach\n${warningBudgetFail.stderr}`,
);
const warningBudgetFailReport = JSON.parse(readFileSync(warningBudgetFailReportPath, 'utf8'));
assert(warningBudgetFailReport.ok === false, 'failing warning budget report should expose blocking status');
assert(warningBudgetFailReport.counts.errors === 1, 'failing warning budget report should expose the single budget error');
assert(warningBudgetFailReport.counts.warnings === 8, 'failing warning budget report should preserve warning count');
assert(warningBudgetFailReport.warning_details.length === 8, 'failing warning budget report should preserve structured warning details');
assert(warningBudgetFailReport.readiness.status === 'blocked', 'failing warning budget report should mark lane blocked');
assert(warningBudgetFailReport.readiness.warning_budget.max_warnings === 7, 'failing warning budget report should record max warnings');
assert(warningBudgetFailReport.readiness.warning_budget.within_budget === false, 'failing warning budget report should mark budget breach');
assert(
  warningBudgetFailReport.errors.includes('catalog warnings exceed budget: 8 warning(s) > max 7'),
  'failing warning budget report should include the blocking budget error',
);


copyFileSync(categoryFixturePath, categoryFixtureBackupPath);
try {
  const originalCategoryFixture = readFileSync(categoryFixturePath, 'utf8');
  writeFileSync(categoryFixturePath, originalCategoryFixture.replace('category: ui', 'category: premium'));
  const categoryGuard = runValidator({}, []);
  assert(categoryGuard.status !== 0, 'unknown skill category should fail validation');
  assert(
    categoryGuard.stderr.includes("unity-ui: category 'premium' is reserved for non-public catalog lanes"),
    `reserved skill category failure should explain the public/private lane boundary
${categoryGuard.stderr}`,
  );
} finally {
  copyFileSync(categoryFixtureBackupPath, categoryFixturePath);
}

copyFileSync(categoryFixturePath, categoryFixtureBackupPath);
try {
  const originalCategoryFixture = readFileSync(categoryFixturePath, 'utf8');
  writeFileSync(categoryFixturePath, originalCategoryFixture.replace('license: Apache-2.0', 'license: GPL-3.0-only'));
  const licenseGuard = runValidator({}, []);
  assert(licenseGuard.status !== 0, 'disallowed skill license should fail validation');
  assert(
    licenseGuard.stderr.includes("unity-ui: license 'GPL-3.0-only' is explicitly disallowed for public catalog skills"),
    `disallowed license failure should explain the denylist breach\n${licenseGuard.stderr}`,
  );
} finally {
  copyFileSync(categoryFixtureBackupPath, categoryFixturePath);
}

copyFileSync(duplicatePackFixturePath, duplicatePackFixtureBackupPath);
try {
  const originalDuplicatePackFixture = readFileSync(duplicatePackFixturePath, 'utf8');
  writeFileSync(duplicatePackFixturePath, originalDuplicatePackFixture.replace('version: 0.1.0', 'version: canary'));
  const packVersionGuard = runValidator({}, []);
  assert(packVersionGuard.status !== 0, 'non-semver-like pack version should fail validation');
  assert(
    packVersionGuard.stderr.includes('unity-performance-starter: pack version is not semver-like'),
    `pack version failure should explain the semver-like contract\n${packVersionGuard.stderr}`,
  );
} finally {
  copyFileSync(duplicatePackFixtureBackupPath, duplicatePackFixturePath);
}

copyFileSync(duplicatePackFixturePath, duplicatePackFixtureBackupPath);
try {
  const originalDuplicatePackFixture = readFileSync(duplicatePackFixturePath, 'utf8');
  writeFileSync(
    duplicatePackFixturePath,
    originalDuplicatePackFixture.replace('skills:\n  - unity-performance', 'skills:\n  - unity-performance\n  - unity-performance'),
  );
  const duplicatePackGuard = runValidator({}, []);
  assert(duplicatePackGuard.status !== 0, 'duplicate pack skill entries should fail validation');
  assert(
    duplicatePackGuard.stderr.includes("unity-performance-starter: skills lists 'unity-performance' more than once"),
    `duplicate pack skill failure should explain the duplicate entry\n${duplicatePackGuard.stderr}`,
  );
} finally {
  copyFileSync(duplicatePackFixtureBackupPath, duplicatePackFixturePath);
}

copyFileSync(duplicatePackFixturePath, duplicatePackFixtureBackupPath);
try {
  const originalDuplicatePackFixture = readFileSync(duplicatePackFixturePath, 'utf8');
  writeFileSync(
    duplicatePackFixturePath,
    originalDuplicatePackFixture.replace('install_order:\n  - unity-performance', 'install_order:\n  - unity-performance\n  - unity-performance'),
  );
  const duplicateInstallOrderGuard = runValidator({}, []);
  assert(duplicateInstallOrderGuard.status !== 0, 'duplicate pack install_order entries should fail validation');
  assert(
    duplicateInstallOrderGuard.stderr.includes("unity-performance-starter: install_order lists 'unity-performance' more than once"),
    `duplicate pack install_order failure should explain the duplicate entry\n${duplicateInstallOrderGuard.stderr}`,
  );
} finally {
  copyFileSync(duplicatePackFixtureBackupPath, duplicatePackFixturePath);
}


copyFileSync(duplicatePackFixturePath, duplicatePackFixtureBackupPath);
try {
  const originalDuplicatePackFixture = readFileSync(duplicatePackFixturePath, 'utf8');
  writeFileSync(
    duplicatePackFixturePath,
    originalDuplicatePackFixture.replace('install_order:\n  - unity-performance', 'install_order:\n  - unity-performance\n  - unity-ui'),
  );
  const undeclaredInstallOrderGuard = runValidator({}, []);
  assert(undeclaredInstallOrderGuard.status !== 0, 'pack install_order entries outside skills should fail validation');
  assert(
    undeclaredInstallOrderGuard.stderr.includes("unity-performance-starter: install_order includes undeclared skill 'unity-ui'"),
    `undeclared install_order failure should explain the mismatched entry\n${undeclaredInstallOrderGuard.stderr}`,
  );
} finally {
  copyFileSync(duplicatePackFixtureBackupPath, duplicatePackFixturePath);
}

copyFileSync(duplicatePackFixturePath, duplicatePackFixtureBackupPath);
try {
  const originalDuplicatePackFixture = readFileSync(duplicatePackFixturePath, 'utf8');
  writeFileSync(
    duplicatePackFixturePath,
    originalDuplicatePackFixture.replace('install_order:\n  - unity-performance', 'install_order: []'),
  );
  const missingInstallOrderGuard = runValidator({}, []);
  assert(missingInstallOrderGuard.status !== 0, 'pack skills missing from install_order should fail validation');
  assert(
    missingInstallOrderGuard.stderr.includes("unity-performance-starter: install_order is missing declared skill 'unity-performance'"),
    `missing install_order failure should explain the mismatched entry\n${missingInstallOrderGuard.stderr}`,
  );
} finally {
  copyFileSync(duplicatePackFixtureBackupPath, duplicatePackFixturePath);
}


const missingReportValue = runValidator({}, ['--report']);
assert(missingReportValue.status !== 0, 'missing --report value should fail');
assert(
  missingReportValue.stderr.includes("--report requires a path, got '<missing>'"),
  `missing --report value should explain the parse failure
${missingReportValue.stderr}`,
);

const flagLikeReportValue = runValidator({}, ['--report', '--strict-pack-skills']);
assert(flagLikeReportValue.status !== 0, 'flag-like --report value should fail instead of swallowing the next option');
assert(
  flagLikeReportValue.stderr.includes("--report requires a path, got '--strict-pack-skills'"),
  `flag-like --report value should explain the parse failure
${flagLikeReportValue.stderr}`,
);

const emptyInlineReportValue = runValidator({}, ['--report=']);
assert(emptyInlineReportValue.status !== 0, 'empty inline --report value should fail');
assert(
  emptyInlineReportValue.stderr.includes("--report requires a path, got '<missing>'"),
  `empty inline --report value should explain the parse failure
${emptyInlineReportValue.stderr}`,
);

const warningBudgetMissingValue = runValidator({}, ['--max-warnings']);
assert(warningBudgetMissingValue.status !== 0, 'missing --max-warnings value should fail');
assert(
  warningBudgetMissingValue.stderr.includes("--max-warnings requires a non-negative integer, got '<missing>'"),
  `missing --max-warnings value should explain the parse failure\n${warningBudgetMissingValue.stderr}`,
);

const warningBudgetInvalidValue = runValidator({}, ['--max-warnings=one']);
assert(warningBudgetInvalidValue.status !== 0, 'non-integer --max-warnings value should fail');
assert(
  warningBudgetInvalidValue.stderr.includes("--max-warnings requires a non-negative integer, got 'one'"),
  `invalid --max-warnings value should explain the parse failure\n${warningBudgetInvalidValue.stderr}`,
);

console.log('✅ catalog validator strict/soft planned-skill contract passed');
