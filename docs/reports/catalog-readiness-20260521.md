# Catalog Readiness Report — 2026-05-21

Branch: `slice/anchor-catalog-readiness-score-20260521-2300`
Base review owner: Crown
Scope: public `gameforge-skills` catalog metadata, manifest generation, and CI gates.

## Current catalog truth

- Implemented public skills: 19
- Public packs: 5
- Planned pack skill references: 4 unique planned skills, emitted as 8 soft warnings because both `skills` and `install_order` reference them.
- Machine-readable artifact: `catalog/manifest.json`
- Generator: `scripts/generate-catalog-manifest.mjs`
- Validator: `scripts/validate-catalog-contracts.mjs`

## Merge-readiness checks

| Check | Command | Result |
| --- | --- | --- |
| Catalog contract validation | `node scripts/validate-catalog-contracts.mjs` | PASS with 8 planned-skill warnings |
| Manifest freshness | `node tests/test-catalog-manifest.mjs` | PASS |
| Strict/soft planned-skill behavior | `node tests/test-catalog-validator-strict.mjs` | PASS |
| Strict availability gate | `GF_STRICT_PACK_SKILLS=1 node scripts/validate-catalog-contracts.mjs` | EXPECTED FAIL until planned skills ship |

## Intentional warning inventory

These warnings are accepted in default validation so roadmap packs can remain visible without blocking the public catalog:

- `indie-essentials-pack`: `unity-savegame`, `unity-input`
- `mobile-performance-pack`: `unity-memory`, `unity-gpu`

Strict mode intentionally turns those warnings into failures for release/publishing rehearsals.

## Integration notes for Crown

- This branch does not change authored skill content or pack promises; it hardens catalog truth around already-authored metadata.
- `install_order` is preserved exactly as authored instead of alphabetically sorting dependency order.
- CI now checks validator default behavior, manifest freshness, and strict-mode failure semantics.
- Recommended Crown decision: merge this as catalog infrastructure, then create follow-up slices for either planned skill implementation or pack promise reduction.

## Scorecard follow-up

See `docs/reports/catalog-readiness-score-20260521.md` for the Crown-facing merge score and decision options.
