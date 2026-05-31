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

const fileReport = runReporter(['--out', reportPath]);
assert(fileReport.status === 0, `file report should pass\n${fileReport.stdout}\n${fileReport.stderr}`);
assert(fileReport.stdout.includes(`wrote ${reportPath}`), 'file report should announce output path');
const fileBody = readFileSync(reportPath, 'utf8');
assert(fileBody === stdoutReport.stdout, 'file report body should match stdout report body');

const missingOut = runReporter(['--out']);
assert(missingOut.status !== 0, 'missing --out value should fail');
assert(missingOut.stderr.includes("--out requires a path, got '<missing>'"), 'missing --out failure should be explicit');

writeFileSync(badManifestPath, JSON.stringify({ schema: 'wrong.schema', packs: [] }));
const badSchema = runReporter(['--manifest', badManifestPath]);
assert(badSchema.status !== 0, 'bad manifest schema should fail');
assert(badSchema.stderr.includes("unsupported manifest schema 'wrong.schema'"), 'bad schema failure should be explicit');

console.log('✅ catalog roadmap debt report smoke passed');
