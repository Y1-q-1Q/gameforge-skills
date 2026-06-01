# Catalog Contract Validation

`gameforge-skills` is consumed as a catalog, not a compiled package. The most valuable CI gate is therefore a contract check that catches broken metadata before an agent, docs site, or hub importer indexes the repo.

## Local check

```bash
node scripts/validate-catalog-contracts.mjs
```

The default mode is release-friendly:

- validates every `skills/*/SKILL.md` has YAML frontmatter and required metadata;
- verifies skill directory names match `name`;
- verifies public skill categories and licenses stay inside the catalog policy allowlists exposed in `catalog/manifest.json`;
- verifies versions are semver-like for both skills and packs;
- verifies declared skill references and context-block references exist;
- verifies `combines_with`, `depends_on`, and `conflicts_with` point at existing skills;
- validates every `packs/*/PACK.md` and its glue files;
- verifies each pack's `install_order` is a one-to-one ordering of its declared `skills` entries, so installer/importer lanes cannot silently drop a skill or add an undeclared dependency;
- generates `catalog/manifest.json` from authored metadata while preserving each pack's dependency-sensitive `install_order` exactly as written;
- checks the committed manifest is fresh against `scripts/generate-catalog-manifest.mjs` output;
- checks the README skill-count badge and public catalog table against the catalog size;
- warns, but does not fail, for roadmap pack skills that are not implemented yet.

## Machine-readable report

```bash
node scripts/validate-catalog-contracts.mjs --report catalog/contract-report.json
GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs --report catalog/strict-contract-report.json
```

The optional `--report`/`--report=...` flag writes `gameforge.skills.catalogContractReport.v1` JSON with `ok`, `mode`, `counts`, `readiness`, `policy`, `warnings`, `warning_details`, and `errors`. The `policy` snapshot uses `gameforge.skills.catalogPolicy.v1` and includes public allowlists plus explicit reserved/denylisted lanes:

- `allowed_skill_categories`: public catalog categories accepted by this repo;
- `reserved_skill_categories`: categories intentionally kept out of the public catalog, such as `premium`, `paid`, `private`, and `internal`;
- `allowed_skill_licenses`: licenses accepted for public skills;
- `disallowed_skill_licenses`: licenses that are explicitly blocked for public catalog rows.

Crown, CI, hub importers, and external catalog mirrors can explain both why a catalog row passed and why a premium/private or incompatible-license row was rejected without importing local validator code. The report is intentionally generated on demand rather than committed by default.

## Strict pack skill availability

```bash
GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs
```

Strict mode turns unavailable/planned pack skills into failures. Use it before publishing a pack as fully installable.

## Roadmap debt report

```bash
node scripts/report-catalog-roadmap-debt.mjs
node scripts/report-catalog-roadmap-debt.mjs --out docs/reports/catalog-roadmap-debt.md
```

The roadmap debt reporter converts `catalog/manifest.json` planned pack-skill references into an operator Markdown table. Use it when Crown, Hub, or docs lanes need a point-in-time view of which packs still depend on future skills before strict release.

## Current known warnings

As of this guard, two existing packs intentionally reference planned skills:

- `indie-essentials-pack`: `unity-savegame`, `unity-input`
- `mobile-performance-pack`: `unity-memory`, `unity-gpu`

The public README catalog is expected to list every implemented `skills/*` directory, including runtime/support skills such as `unity-project-context`, so docs, hub importers, and CI all agree on the visible catalog.
