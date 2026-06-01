#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  allowedSkillCategories,
  allowedSkillCategorySet,
  allowedSkillLicenses,
  allowedSkillLicenseSet,
  describeCatalogPolicy,
  disallowedSkillLicenseSet,
  reservedSkillCategorySet,
} from './catalog-policy.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(scriptDir);
const errors = [];
const warnings = [];
const warningDetails = [];
const args = process.argv.slice(2);
let reportPath = null;
let strictPackSkills = process.env.GF_STRICT_PACK_SKILLS === '1';
let maxWarnings = null;
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === '--report') {
    const raw = args[i + 1] ?? '';
    if (!raw || raw.startsWith('--')) fail(`--report requires a path, got '${raw || '<missing>'}'`);
    else reportPath = raw;
    i += 1;
  } else if (arg.startsWith('--report=')) {
    const raw = arg.slice('--report='.length);
    if (!raw) fail("--report requires a path, got '<missing>'");
    else reportPath = raw;
  } else if (arg === '--strict-pack-skills') {
    strictPackSkills = true;
  } else if (arg === '--max-warnings') {
    const raw = args[i + 1] ?? '';
    if (!/^\d+$/.test(raw)) fail(`--max-warnings requires a non-negative integer, got '${raw || '<missing>'}'`);
    else maxWarnings = Number(raw);
    i += 1;
  } else if (arg.startsWith('--max-warnings=')) {
    const raw = arg.slice('--max-warnings='.length);
    if (!/^\d+$/.test(raw)) fail(`--max-warnings requires a non-negative integer, got '${raw || '<missing>'}'`);
    else maxWarnings = Number(raw);
  } else {
    fail(`unknown argument '${arg}'`);
  }
}
if (reportPath === '') reportPath = null;

function fail(message) { errors.push(message); }
function warn(message, detail = {}) {
  warnings.push(message);
  warningDetails.push({
    message,
    ...detail,
  });
}
function listDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isDirectory())
    .sort();
}
function read(path) { return readFileSync(path, 'utf8'); }
function frontmatter(path) {
  const body = read(path);
  const match = body.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) return null;
  return match[1];
}
function scalar(fm, key) {
  const match = fm.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : null;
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
function itemsFromBlock(text) {
  return [...text.matchAll(/^\s+-\s+([a-zA-Z0-9_.\/-]+)\s*(?:#.*)?$/gm)].map((m) => m[1]);
}
function subBlock(text, key) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim() === `${key}:` || line.trim() === `${key}: []`);
  if (start < 0) return '';
  if (lines[start].trim().endsWith('[]')) return '';
  const out = [];
  const indent = (lines[start].match(/^\s*/) ?? [''])[0].length;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    const lineIndent = (line.match(/^\s*/) ?? [''])[0].length;
    if (lineIndent <= indent && /^\s*[a-zA-Z_][\w-]*:/.test(line)) break;
    out.push(line);
  }
  return out.join('\n');
}
function filesFromYamlEntries(text) {
  return [...text.matchAll(/^\s+-\s+file:\s*([^\s#]+).*$/gm)].map((m) => m[1]);
}
function inlineReferenceLists(text) {
  const refs = [];
  for (const match of text.matchAll(/references:\s*\[([^\]]*)\]/g)) {
    refs.push(...match[1].split(',').map((item) => item.trim()).filter(Boolean));
  }
  return refs;
}
function assertNoDuplicates(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) fail(`${label} lists '${value}' more than once`);
    seen.add(value);
  }
}
function writeReport({ skillCount, packCount, strictPackSkills, maxWarnings }) {
  if (!reportPath) return;
  const resolved = isAbsolute(reportPath) ? reportPath : join(root, reportPath);
  mkdirSync(dirname(resolved), { recursive: true });
  const report = {
    schema: 'gameforge.skills.catalogContractReport.v1',
    validator: 'scripts/validate-catalog-contracts.mjs',
    mode: strictPackSkills ? 'strict-pack-skill-availability' : 'default-soft-roadmap-warnings',
    ok: errors.length === 0,
    counts: {
      skills: skillCount,
      packs: packCount,
      warnings: warnings.length,
      errors: errors.length,
    },
    readiness: {
      status: errors.length === 0 ? 'mergeable' : 'blocked',
      blocking_errors: errors.length,
      warning_count: warnings.length,
      warning_budget: maxWarnings === null ? null : {
        max_warnings: maxWarnings,
        within_budget: warnings.length <= maxWarnings,
      },
    },
    policy: describeCatalogPolicy(),
    warnings,
    warning_details: warningDetails,
    errors,
  };
  writeFileSync(resolved, `${JSON.stringify(report, null, 2)}\n`);
}

function assertCatalogManifestFresh() {
  const manifestPath = join(root, 'catalog', 'manifest.json');
  if (!existsSync(manifestPath)) {
    fail('catalog/manifest.json is missing; run node scripts/generate-catalog-manifest.mjs');
    return;
  }

  const tempDir = mkdtempSync(join(tmpdir(), 'gf-catalog-contracts-'));
  const generatedPath = join(tempDir, 'manifest.json');
  try {
    execFileSync(process.execPath, [join(root, 'scripts/generate-catalog-manifest.mjs'), generatedPath], {
      cwd: '/',
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const committed = read(manifestPath);
    const generated = read(generatedPath);
    if (committed !== generated) {
      fail('catalog/manifest.json is stale; run node scripts/generate-catalog-manifest.mjs and commit the result');
    }
  } catch (error) {
    fail(`catalog manifest freshness check could not run: ${error.message}`);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

const skillDirs = listDirs(join(root, 'skills'));
const skillNames = new Set(skillDirs.map((dir) => dir.split('/').pop()));
let packDirs = [];

for (const dir of skillDirs) {
  const name = dir.split('/').pop();
  const skillPath = join(dir, 'SKILL.md');
  if (!existsSync(skillPath)) {
    fail(`${name}: missing SKILL.md`);
    continue;
  }

  const fm = frontmatter(skillPath);
  if (!fm) {
    fail(`${name}: SKILL.md missing YAML frontmatter`);
    continue;
  }

  for (const key of ['name', 'version', 'description', 'engine', 'category', 'license']) {
    if (!scalar(fm, key)) fail(`${name}: missing required metadata '${key}'`);
  }
  const category = scalar(fm, 'category');
  if (category && reservedSkillCategorySet.has(category)) {
    fail(`${name}: category '${category}' is reserved for non-public catalog lanes`);
  }
  if (category && !allowedSkillCategorySet.has(category)) {
    fail(`${name}: category '${category}' is not in allowed skill categories: ${allowedSkillCategories.join(', ')}`);
  }
  const declaredName = scalar(fm, 'name');
  if (declaredName && declaredName !== name) fail(`${name}: frontmatter name '${declaredName}' does not match directory`);
  const license = scalar(fm, 'license');
  if (license && disallowedSkillLicenseSet.has(license)) {
    fail(`${name}: license '${license}' is explicitly disallowed for public catalog skills`);
  }
  if (license && !allowedSkillLicenseSet.has(license)) {
    fail(`${name}: license '${license}' is not in allowed skill licenses: ${allowedSkillLicenses.join(', ')}`);
  }
  if (!/^\d+\.\d+\.\d+/.test(scalar(fm, 'version') ?? '')) fail(`${name}: version is not semver-like`);

  const referenceEntries = filesFromYamlEntries(block(fm, 'references'));
  if (referenceEntries.length === 0) fail(`${name}: no top-level reference entries`);
  for (const file of referenceEntries) {
    if (!existsSync(join(dir, file))) fail(`${name}: missing declared reference ${file}`);
  }
  for (const file of inlineReferenceLists(fm)) {
    const normalized = file.startsWith('references/') ? file : `references/${file}`;
    if (!existsSync(join(dir, normalized))) fail(`${name}: missing context block reference ${normalized}`);
  }

  const composition = block(fm, 'composition');
  const relationNames = [
    ...itemsFromBlock(subBlock(composition, 'combines_with')),
    ...itemsFromBlock(subBlock(composition, 'depends_on')),
    ...itemsFromBlock(subBlock(composition, 'conflicts_with')),
  ];
  for (const related of relationNames) {
    if (!skillNames.has(related)) fail(`${name}: composition relation references unknown skill '${related}'`);
  }
}

packDirs = listDirs(join(root, 'packs'));
for (const dir of packDirs) {
  const name = dir.split('/').pop();
  const packPath = join(dir, 'PACK.md');
  if (!existsSync(packPath)) {
    fail(`${name}: missing PACK.md`);
    continue;
  }
  const fm = frontmatter(packPath);
  if (!fm) {
    fail(`${name}: PACK.md missing YAML frontmatter`);
    continue;
  }
  for (const key of ['name', 'version', 'description', 'engine']) {
    if (!scalar(fm, key)) fail(`${name}: missing pack metadata '${key}'`);
  }
  if (scalar(fm, 'name') !== name) fail(`${name}: frontmatter name '${scalar(fm, 'name')}' does not match directory`);
  if (!/^\d+\.\d+\.\d+/.test(scalar(fm, 'version') ?? '')) fail(`${name}: pack version is not semver-like`);
  const declaredSkills = itemsFromBlock(block(fm, 'skills'));
  const installOrder = itemsFromBlock(block(fm, 'install_order'));
  assertNoDuplicates(declaredSkills, `${name}: skills`);
  assertNoDuplicates(installOrder, `${name}: install_order`);
  for (const skill of declaredSkills) {
    if (!installOrder.includes(skill)) fail(`${name}: install_order is missing declared skill '${skill}'`);
  }
  for (const skill of installOrder) {
    if (!declaredSkills.includes(skill)) fail(`${name}: install_order includes undeclared skill '${skill}'`);
  }
  for (const skill of declaredSkills) {
    if (!skillNames.has(skill)) {
      const message = `${name}: pack references unavailable/planned skill '${skill}'`;
      strictPackSkills ? fail(message) : warn(message, { type: 'planned-pack-skill', pack: name, field: 'skills', skill });
    }
  }
  for (const skill of installOrder) {
    if (!skillNames.has(skill)) {
      const message = `${name}: install_order references unavailable/planned skill '${skill}'`;
      strictPackSkills ? fail(message) : warn(message, { type: 'planned-pack-skill', pack: name, field: 'install_order', skill });
    }
  }
  for (const file of filesFromYamlEntries(block(fm, 'glue'))) {
    if (!existsSync(join(dir, file))) fail(`${name}: missing glue file ${file}`);
  }
}

const readmePath = join(root, 'README.md');
if (existsSync(readmePath)) {
  const readme = read(readmePath);
  const badge = readme.match(/badge\/skills-(\d+)-/);
  if (badge && Number(badge[1]) !== skillNames.size) {
    fail(`README skill badge says ${badge[1]} but skills/ contains ${skillNames.size}`);
  }
  const catalogMatches = [...readme.matchAll(/\| \[([^\]]+)\]\(skills\/([^)\/]+)\/\)/g)];
  const catalogLinks = catalogMatches.map((m) => m[1]);
  const catalogTargets = catalogMatches.map((m) => m[2]);
  const duplicateLabels = catalogLinks.filter((skill, index) => catalogLinks.indexOf(skill) !== index);
  const duplicateTargets = catalogTargets.filter((skill, index) => catalogTargets.indexOf(skill) !== index);
  for (const skill of new Set(duplicateLabels)) fail(`README catalog lists skill label '${skill}' more than once`);
  for (const skill of new Set(duplicateTargets)) fail(`README catalog links to skill '${skill}' more than once`);
  for (const skill of skillNames) {
    if (!catalogLinks.includes(skill)) fail(`README catalog does not list skill '${skill}'`);
    if (!catalogTargets.includes(skill)) fail(`README catalog does not link skill '${skill}'`);
  }
  for (const skill of catalogLinks) {
    if (!skillNames.has(skill)) fail(`README catalog lists unknown skill label '${skill}'`);
  }
  for (const skill of catalogTargets) {
    if (!skillNames.has(skill)) fail(`README catalog links unknown skill directory '${skill}'`);
  }
  if (catalogLinks.length !== skillNames.size) {
    fail(`README catalog lists ${catalogLinks.length} skills but skills/ contains ${skillNames.size}`);
  }
}

assertCatalogManifestFresh();

if (maxWarnings !== null && warnings.length > maxWarnings) {
  fail(`catalog warnings exceed budget: ${warnings.length} warning(s) > max ${maxWarnings}`);
}

for (const warning of warnings) console.warn(`⚠️  ${warning}`);
if (warnings.length) {
  console.warn(`⚠️  Catalog contract validation emitted ${warnings.length} warning(s); set GF_STRICT_PACK_SKILLS=1 to make planned pack skills blocking.`);
}
writeReport({ skillCount: skillNames.size, packCount: packDirs.length, strictPackSkills, maxWarnings });
if (errors.length) {
  console.error(`\n❌ Catalog contract validation failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log(`✅ Catalog contract validation passed (${skillNames.size} skills, ${packDirs.length} packs, ${warnings.length} warning(s))`);
