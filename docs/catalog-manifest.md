# Catalog Manifest Contract

`catalog/manifest.json` is the machine-readable index for GameForge public skills and packs. It lets GameForge Hub, docs, CLIs, and future marketplace flows consume the same catalog truth without scraping `README.md` tables.

## Source of truth

- Skill entries are generated from `skills/*/SKILL.md` YAML frontmatter.
- Pack entries are generated from `packs/*/PACK.md` YAML frontmatter.
- The committed artifact is `catalog/manifest.json`.
- The generator is `scripts/generate-catalog-manifest.mjs`.
- The validator is `scripts/validate-catalog-contracts.mjs`.
- Both scripts resolve the repository root from their own file location, so CI, Hub ingestion jobs, and local operators may call them from any current working directory without accidentally scanning another workspace's `skills/` tree.

## Regenerate

```bash
node scripts/generate-catalog-manifest.mjs
```

## Verify before merge

```bash
node scripts/validate-catalog-contracts.mjs
node tests/test-catalog-manifest.mjs
node tests/test-catalog-validator-strict.mjs
```

`tests/test-catalog-manifest.mjs` invokes the generator from a temporary working directory, generates a temporary manifest, and compares it with the committed `catalog/manifest.json`. This catches both stale generated output and accidental generator `process.cwd()` coupling before Crown integration. The same freshness check is now wired into `.github/workflows/ci.yml` as `Check catalog manifest freshness`, which prevents PRs from merging catalog metadata changes without the regenerated artifact.

`tests/test-catalog-validator-strict.mjs` protects the planned-skill policy: default validation must pass while summarizing planned-skill warnings, and `GF_STRICT_PACK_SKILLS=1` must fail with the exact blocking errors Crown should see when a release lane requires fully implemented pack skills. It also guards authored pack install order parity: every `install_order` entry must be declared in `skills`, and every declared skill must appear exactly once in `install_order`.

## Roadmap debt operator report

Catalog operators can generate a point-in-time roadmap debt report from the manifest without re-running validation:

```bash
node scripts/report-catalog-roadmap-debt.mjs
node scripts/report-catalog-roadmap-debt.mjs --format=json
```

Markdown remains the default human handoff format. JSON output uses `gameforge.skills.catalogRoadmapDebtReport.v1` and exposes the same summary, pack debt rows, unique planned-skill list, and strict release-gate command for Crown/Hub automation. Use `--out path` with either format when a scheduler needs to archive an artifact.

## Current shape

The v1 schema currently exposes:

- `counts.skills`, `counts.packs`, `counts.planned_pack_skills`, `counts.planned_pack_skill_references`
- `readiness`: score, max score, status, blocking error count, warning count, and strict-release policy hint
- `skills[]`: name, version, description, engine, category, license, path, references, composition
- `packs[]`: name, version, description, engine, path, skills, implemented/planned skill partition, install order, planned-skill reference inventory, glue references

Warnings for planned pack skills are allowed when a pack intentionally references a future skill. The manifest mirrors those soft warnings through `packs[].planned_skill_references`: `skills[]` names planned entries from the pack's public skill list, `install_order[]` names planned entries that appear in the authored install sequence, and `total` counts both surfaces. `counts.planned_pack_skill_references` is the repo-level sum of those per-pack totals, so Hub/docs/Crown can display the same roadmap debt that the validator reports without scraping stderr.

The top-level `readiness` object gives Hub and Crown a machine-readable go/no-go summary without parsing Markdown scorecards. Current scoring starts at 100 and subtracts 5 points per planned pack skill reference, capped at 0. A catalog with planned references is `mergeable-with-roadmap-warnings`; a catalog with no planned references is `release-ready`. Release lanes that require every pack skill to exist should still run `GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs`, which remains the blocking authority. Validation errors remain blocking for missing implemented paths, duplicate catalog entries, stale README skill rows, or stale generated manifest output.
