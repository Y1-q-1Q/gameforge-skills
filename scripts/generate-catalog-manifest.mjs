#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedSkillCategories, allowedSkillLicenses } from './catalog-policy.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(scriptDir);
const outArg = process.argv[2] ?? join('catalog', 'manifest.json');
const outPath = isAbsolute(outArg) ? outArg : join(root, outArg);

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
  if (!match) throw new Error(`${path}: missing YAML frontmatter`);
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
function listItems(text) {
  return [...text.matchAll(/^\s+-\s+([a-zA-Z0-9_.\/-]+)\s*(?:#.*)?$/gm)].map((m) => m[1]);
}
function filesFromYamlEntries(text) {
  return [...text.matchAll(/^\s+-\s+file:\s*([^\s#]+).*$/gm)].map((m) => m[1]);
}
function subBlock(text, key) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim() === `${key}:` || line.trim() === `${key}: []`);
  if (start < 0 || lines[start].trim().endsWith('[]')) return '';
  const indent = (lines[start].match(/^\s*/) ?? [''])[0].length;
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    const lineIndent = (line.match(/^\s*/) ?? [''])[0].length;
    if (lineIndent <= indent && /^\s*[a-zA-Z_][\w-]*:/.test(line)) break;
    out.push(line);
  }
  return out.join('\n');
}

const skills = listDirs(join(root, 'skills')).map((dir) => {
  const name = dir.split('/').pop();
  const fm = frontmatter(join(dir, 'SKILL.md'));
  const composition = block(fm, 'composition');
  return {
    name,
    version: scalar(fm, 'version'),
    description: scalar(fm, 'description'),
    engine: scalar(fm, 'engine'),
    category: scalar(fm, 'category'),
    license: scalar(fm, 'license'),
    path: `skills/${name}`,
    references: filesFromYamlEntries(block(fm, 'references')).sort(),
    composition: {
      combines_with: listItems(subBlock(composition, 'combines_with')).sort(),
      depends_on: listItems(subBlock(composition, 'depends_on')).sort(),
      conflicts_with: listItems(subBlock(composition, 'conflicts_with')).sort(),
    },
  };
});

const skillNames = new Set(skills.map((skill) => skill.name));
const packs = listDirs(join(root, 'packs')).map((dir) => {
  const name = dir.split('/').pop();
  const fm = frontmatter(join(dir, 'PACK.md'));
  const declaredSkills = listItems(block(fm, 'skills')).sort();
  const installOrder = listItems(block(fm, 'install_order'));
  const plannedFromSkills = declaredSkills.filter((skill) => !skillNames.has(skill));
  const plannedFromInstallOrder = installOrder.filter((skill) => !skillNames.has(skill));
  return {
    name,
    version: scalar(fm, 'version'),
    description: scalar(fm, 'description'),
    engine: scalar(fm, 'engine'),
    path: `packs/${name}`,
    skills: declaredSkills,
    implemented_skills: declaredSkills.filter((skill) => skillNames.has(skill)),
    planned_skills: plannedFromSkills,
    install_order: installOrder,
    planned_skill_references: {
      skills: plannedFromSkills,
      install_order: plannedFromInstallOrder,
      total: plannedFromSkills.length + plannedFromInstallOrder.length,
    },
    glue: filesFromYamlEntries(block(fm, 'glue')).sort(),
  };
});

const plannedPackSkills = packs.reduce((sum, pack) => sum + pack.planned_skills.length, 0);
const plannedPackSkillReferences = packs.reduce((sum, pack) => sum + pack.planned_skill_references.total, 0);
const readinessScore = 100 - Math.min(100, plannedPackSkillReferences * 5);

const manifest = {
  schema: 'gameforge.skills.catalogManifest.v1',
  generated_from: 'scripts/generate-catalog-manifest.mjs',
  counts: {
    skills: skills.length,
    packs: packs.length,
    planned_pack_skills: plannedPackSkills,
    planned_pack_skill_references: plannedPackSkillReferences,
  },
  policy: {
    allowed_skill_categories: allowedSkillCategories,
    allowed_skill_licenses: allowedSkillLicenses,
  },
  readiness: {
    score: readinessScore,
    max_score: 100,
    status: plannedPackSkillReferences === 0 ? 'release-ready' : 'mergeable-with-roadmap-warnings',
    blocking_errors: 0,
    warning_count: plannedPackSkillReferences,
    policy: 'default catalog validation permits planned pack skill references; GF_STRICT_PACK_SKILLS=1 blocks them for release lanes',
  },
  skills,
  packs,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`wrote ${outArg} (${skills.length} skills, ${packs.length} packs)`);
