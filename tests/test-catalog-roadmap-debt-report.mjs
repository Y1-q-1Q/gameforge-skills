#!/usr/bin/env node
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(testDir);
const reporter = join(root, 'scripts/report-catalog-roadmap-debt.mjs');
const tempDir = mkdtempSync(join(tmpdir(), 'gf-catalog-roadmap-debt-'));
const reportPath = join(tempDir, 'roadmap-debt.md');
const badManifestPath = join(tempDir, 'bad-manifest.json');
const jsonReportPath = join(tempDir, 'roadmap-debt.json');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function runReporter(args = []) {
  return spawnSync(process.execPath, [reporter, ...args], {
    cwd: tmpdir(),
    encoding: 'utf8',
  });
}

const stdoutReport = runReporter([]);
assert(stdoutReport.status === 0, `stdout report should pass\n${stdoutReport.stdout}\n${stdoutReport.stderr}`);
assert(stdoutReport.stdout.includes('# GameForge Skills Catalog Roadmap Debt'), 'stdout report should include title');
assert(stdoutReport.stdout.includes('- Planned pack-skill references: 8'), 'stdout report should include current roadmap debt count');
assert(stdoutReport.stdout.includes('- Packs with roadmap debt: 2'), 'stdout report should include current debt-pack count');
assert(stdoutReport.stdout.includes('unity-gpu, unity-input, unity-memory, unity-savegame'), 'stdout report should list unique planned skills');
assert(stdoutReport.stdout.includes('| indie-essentials-pack | 4 | unity-input, unity-savegame | unity-input, unity-savegame |'), 'stdout report should include indie pack debt row');
assert(stdoutReport.stdout.includes('| mobile-performance-pack | 4 | unity-gpu, unity-memory | unity-memory, unity-gpu |'), 'stdout report should preserve authored install order debt');
assert(stdoutReport.stdout.includes('GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs'), 'stdout report should document strict release gate');
assert(stdoutReport.stdout.includes('node scripts/report-catalog-roadmap-debt.mjs --fail-on-debt'), 'stdout report should document roadmap debt gate');

const fileReport = runReporter(['--out', reportPath]);
assert(fileReport.status === 0, `file report should pass\n${fileReport.stdout}\n${fileReport.stderr}`);
assert(fileReport.stdout.includes(`wrote ${reportPath}`), 'file report should announce output path');
const fileBody = readFileSync(reportPath, 'utf8');
assert(fileBody === stdoutReport.stdout, 'file report body should match stdout report body');

const jsonStdout = runReporter(['--json']);
assert(jsonStdout.status === 0, `json stdout report should pass\n${jsonStdout.stdout}\n${jsonStdout.stderr}`);
const jsonBody = JSON.parse(jsonStdout.stdout);
assert(jsonBody.schema === 'gameforge.skills.catalogRoadmapDebtReport.v1', 'json report should expose a stable schema');
assert(jsonBody.summary.planned_pack_skill_references === 8, 'json report should expose total planned references');
assert(jsonBody.summary.packs_with_roadmap_debt === 2, 'json report should expose debt pack count');
assert(jsonBody.summary.unique_planned_skills.join(', ') === 'unity-gpu, unity-input, unity-memory, unity-savegame', 'json report should expose sorted unique planned skills');
assert(jsonBody.pack_debt[0].pack === 'indie-essentials-pack', 'json report should sort pack debt rows deterministically');
assert(jsonBody.pack_debt[0].planned_via_skills.join(', ') === 'unity-input, unity-savegame', 'json report should preserve skills debt list');
assert(jsonBody.pack_debt[1].planned_via_install_order.join(', ') === 'unity-memory, unity-gpu', 'json report should preserve authored install order debt');
assert(jsonBody.release_gate.strict_command === 'GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs', 'json report should expose strict release gate command');
assert(jsonBody.release_gate.roadmap_debt_command === 'node scripts/report-catalog-roadmap-debt.mjs --fail-on-debt', 'json report should expose roadmap debt gate command');
assert(jsonBody.release_gate.fail_on_debt.enabled === false, 'json report should mark fail-on-debt disabled by default');
assert(jsonBody.release_gate.fail_on_debt.would_fail === true, 'json report should expose current debt gate result');

const jsonFile = runReporter(['--format=json', '--out', jsonReportPath]);
assert(jsonFile.status === 0, `json file report should pass\n${jsonFile.stdout}\n${jsonFile.stderr}`);
assert(jsonFile.stdout.includes(`wrote ${jsonReportPath}`), 'json file report should announce output path');
assert(readFileSync(jsonReportPath, 'utf8') === jsonStdout.stdout, 'json file report body should match stdout json report');

const failOnDebt = runReporter(['--fail-on-debt']);
assert(failOnDebt.status !== 0, 'fail-on-debt should fail while planned pack-skill references remain');
assert(failOnDebt.stdout.includes('# GameForge Skills Catalog Roadmap Debt'), 'fail-on-debt should still print the markdown report');
assert(failOnDebt.stderr.includes('catalog roadmap debt remains: 8 planned pack-skill reference(s)'), 'fail-on-debt failure should be explicit');

const jsonFailOnDebt = runReporter(['--json', '--fail-on-debt']);
assert(jsonFailOnDebt.status !== 0, 'json fail-on-debt should fail while planned references remain');
const jsonFailBody = JSON.parse(jsonFailOnDebt.stdout);
assert(jsonFailBody.release_gate.fail_on_debt.enabled === true, 'json fail-on-debt report should mark the gate enabled');
assert(jsonFailBody.release_gate.fail_on_debt.would_fail === true, 'json fail-on-debt report should mark current debt as failing');

const missingOut = runReporter(['--out']);
assert(missingOut.status !== 0, 'missing --out value should fail');
assert(missingOut.stderr.includes("--out requires a path, got '<missing>'"), 'missing --out failure should be explicit');

const badFormat = runReporter(['--format=xml']);
assert(badFormat.status !== 0, 'bad format should fail');
assert(badFormat.stderr.includes("--format requires markdown or json, got 'xml'"), 'bad format failure should be explicit');

writeFileSync(badManifestPath, JSON.stringify({ schema: 'wrong.schema', packs: [] }));
const badSchema = runReporter(['--manifest', badManifestPath]);
assert(badSchema.status !== 0, 'bad manifest schema should fail');
assert(badSchema.stderr.includes("unsupported manifest schema 'wrong.schema'"), 'bad schema failure should be explicit');

console.log('✅ catalog roadmap debt report smoke passed');
