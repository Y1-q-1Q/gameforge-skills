#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(scriptDir);
const args = process.argv.slice(2);
let outPath = null;
let manifestPath = join(root, 'catalog/manifest.json');
let format = 'markdown';
let failOnDebt = false;

function usage() {
  return [
    'Usage: node scripts/report-catalog-roadmap-debt.mjs [--manifest path] [--out path] [--format markdown|json] [--fail-on-debt]',
    '',
    'Builds a Markdown or JSON operator report from catalog/manifest.json planned pack-skill references.',
    '--fail-on-debt exits non-zero after writing the report when planned pack-skill references remain.',
  ].join('\n');
}

function die(message) {
  console.error(`❌ ${message}`);
  console.error(usage());
  process.exit(1);
}

function resolveRepoPath(raw) {
  return isAbsolute(raw) ? raw : join(root, raw);
}

for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--out') {
    const raw = args[i + 1] ?? '';
    if (!raw || raw.startsWith('--')) die(`--out requires a path, got '${raw || '<missing>'}'`);
    outPath = resolveRepoPath(raw);
    i += 1;
  } else if (arg.startsWith('--out=')) {
    const raw = arg.slice('--out='.length);
    if (!raw) die("--out requires a path, got '<missing>'");
    outPath = resolveRepoPath(raw);
  } else if (arg === '--format') {
    const raw = args[i + 1] ?? '';
    if (!raw || raw.startsWith('--')) die(`--format requires markdown or json, got '${raw || '<missing>'}'`);
    if (!['markdown', 'json'].includes(raw)) die(`--format requires markdown or json, got '${raw}'`);
    format = raw;
    i += 1;
  } else if (arg.startsWith('--format=')) {
    const raw = arg.slice('--format='.length);
    if (!raw) die("--format requires markdown or json, got '<missing>'");
    if (!['markdown', 'json'].includes(raw)) die(`--format requires markdown or json, got '${raw}'`);
    format = raw;
  } else if (arg === '--json') {
    format = 'json';
  } else if (arg === '--fail-on-debt') {
    failOnDebt = true;
  } else if (arg === '--manifest') {
    const raw = args[i + 1] ?? '';
    if (!raw || raw.startsWith('--')) die(`--manifest requires a path, got '${raw || '<missing>'}'`);
    manifestPath = resolveRepoPath(raw);
    i += 1;
  } else if (arg.startsWith('--manifest=')) {
    const raw = arg.slice('--manifest='.length);
    if (!raw) die("--manifest requires a path, got '<missing>'");
    manifestPath = resolveRepoPath(raw);
  } else if (arg === '--help' || arg === '-h') {
    console.log(usage());
    process.exit(0);
  } else {
    die(`unknown argument '${arg}'`);
  }
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (manifest.schema !== 'gameforge.skills.catalogManifest.v1') {
  die(`unsupported manifest schema '${manifest.schema ?? '<missing>'}'`);
}

const packs = [...manifest.packs].sort((a, b) => {
  const debtDelta = (b.planned_skill_references?.total ?? 0) - (a.planned_skill_references?.total ?? 0);
  return debtDelta || a.name.localeCompare(b.name);
});
const debtPacks = packs.filter((pack) => (pack.planned_skill_references?.total ?? 0) > 0);
const totalDebt = manifest.counts?.planned_pack_skill_references ?? debtPacks.reduce((sum, pack) => sum + pack.planned_skill_references.total, 0);
const uniquePlannedSkills = [...new Set(debtPacks.flatMap((pack) => [
  ...(pack.planned_skill_references?.skills ?? []),
  ...(pack.planned_skill_references?.install_order ?? []),
]))].sort();

function packDebtRows() {
  return packs.map((pack) => {
    const refs = pack.planned_skill_references ?? { skills: [], install_order: [], total: 0 };
    return {
      pack: pack.name,
      planned_references: refs.total,
      planned_via_skills: refs.skills,
      planned_via_install_order: refs.install_order,
      next_action: refs.total > 0
        ? 'Implement listed skills or remove them from this pack before strict release.'
        : 'No planned-skill blocker; keep validator green.',
    };
  });
}

function buildJsonReport() {
  return {
    schema: 'gameforge.skills.catalogRoadmapDebtReport.v1',
    generated_from: 'scripts/report-catalog-roadmap-debt.mjs',
    manifest: manifestPath,
    summary: {
      readiness: {
        score: manifest.readiness?.score ?? null,
        max_score: manifest.readiness?.max_score ?? 100,
        status: manifest.readiness?.status ?? 'unknown',
      },
      catalog: {
        skills: manifest.counts?.skills ?? manifest.skills.length,
        packs: manifest.counts?.packs ?? manifest.packs.length,
      },
      planned_pack_skill_references: totalDebt,
      packs_with_roadmap_debt: debtPacks.length,
      unique_planned_skills: uniquePlannedSkills,
    },
    pack_debt: packDebtRows(),
    release_gate: {
      default_validation: 'permits planned pack skills as roadmap warnings',
      strict_command: 'GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs',
      roadmap_debt_command: 'node scripts/report-catalog-roadmap-debt.mjs --fail-on-debt',
      warning_budget_policy: 'lower only after removing planned references',
      fail_on_debt: {
        enabled: failOnDebt,
        would_fail: totalDebt > 0,
      },
    },
  };
}

function buildMarkdownReport() {
const lines = [];
lines.push('# GameForge Skills Catalog Roadmap Debt');
lines.push('');
lines.push('Generated from `catalog/manifest.json`. Commit this report only when Crown needs a point-in-time operator artifact; otherwise regenerate on demand.');
lines.push('');
lines.push('## Summary');
lines.push('');
lines.push(`- Readiness: ${manifest.readiness?.score ?? 'unknown'}/${manifest.readiness?.max_score ?? 100} (${manifest.readiness?.status ?? 'unknown'})`);
lines.push(`- Catalog: ${manifest.counts?.skills ?? manifest.skills.length} skills, ${manifest.counts?.packs ?? manifest.packs.length} packs`);
lines.push(`- Planned pack-skill references: ${totalDebt}`);
lines.push(`- Packs with roadmap debt: ${debtPacks.length}`);
lines.push(`- Unique planned skills referenced by packs: ${uniquePlannedSkills.length ? uniquePlannedSkills.join(', ') : 'none'}`);
lines.push('');
lines.push('## Pack debt table');
lines.push('');
lines.push('| Pack | Planned references | Planned via `skills` | Planned via `install_order` | Next action |');
lines.push('| --- | ---: | --- | --- | --- |');
for (const pack of packs) {
  const refs = pack.planned_skill_references ?? { skills: [], install_order: [], total: 0 };
  const skills = refs.skills.length ? refs.skills.join(', ') : '—';
  const installOrder = refs.install_order.length ? refs.install_order.join(', ') : '—';
  const nextAction = refs.total > 0
    ? 'Implement listed skills or remove them from this pack before strict release.'
    : 'No planned-skill blocker; keep validator green.';
  lines.push(`| ${pack.name} | ${refs.total} | ${skills} | ${installOrder} | ${nextAction} |`);
}
lines.push('');
lines.push('## Release gate');
lines.push('');
lines.push('- Default catalog validation permits planned pack skills as roadmap warnings.');
lines.push('- Release lanes that require fully installable packs must run `GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs`.');
lines.push('- Operator/CI lanes that only need the roadmap-debt gate can run `node scripts/report-catalog-roadmap-debt.mjs --fail-on-debt`.');
lines.push('- The CI warning budget currently protects the known soft-debt ceiling; lower it only after removing planned references.');
lines.push('');

return `${lines.join('\n')}\n`;
}

const report = format === 'json'
  ? `${JSON.stringify(buildJsonReport(), null, 2)}\n`
  : buildMarkdownReport();
if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, report);
  console.log(`wrote ${outPath}`);
} else {
  process.stdout.write(report);
}

if (failOnDebt && totalDebt > 0) {
  console.error(`❌ catalog roadmap debt remains: ${totalDebt} planned pack-skill reference(s)`);
  process.exit(1);
}
