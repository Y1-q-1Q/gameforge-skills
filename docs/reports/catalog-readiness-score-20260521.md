# Catalog Readiness Scorecard — 2026-05-21 23:40 CST

Branch: `slice/anchor-catalog-readiness-score-20260521-2300`
Review authority: Crown
Purpose: convert the catalog readiness work into a small go/no-go scorecard for merge review.

## Score

| Area | Score | Evidence | Merge impact |
| --- | ---: | --- | --- |
| Machine-readable catalog artifact | 5/5 | `catalog/manifest.json` generated from 19 skills and 5 packs | Ready |
| Freshness guard | 5/5 | `tests/test-catalog-manifest.mjs` compares generated temp manifest with committed artifact | Ready |
| Validator portability | 5/5 | generator/validator resolve repo root from script location instead of caller cwd | Ready |
| Pack install order correctness | 5/5 | `install_order` preserves authored order; test asserts pack YAML order equals manifest order | Ready |
| Planned-skill policy clarity | 4/5 | default mode passes with 8 explicit warnings; strict mode fails as expected | Ready with known roadmap warnings |
| Crown handoff clarity | 4/5 | readiness report documents checks, warning inventory, and follow-up choices | Ready |

Overall readiness: **28/30 — mergeable as catalog infrastructure**.

## Current known non-blocking warnings

Default validation intentionally allows these roadmap pack references:

- `indie-essentials-pack`: `unity-savegame`, `unity-input`
- `mobile-performance-pack`: `unity-memory`, `unity-gpu`

These remain visible as warnings so the public catalog can expose roadmap packs while strict release lanes can block on full implementation.

## Crown decision options

1. **Merge infrastructure now**: accept the 8 known default warnings and rely on strict mode for release rehearsal.
2. **Reduce pack promises first**: remove planned skill references from public packs before merge.
3. **Implement planned skills next**: keep pack promises and create follow-up bounded slices for the four planned skills.

Anchor recommendation: choose option 1, then schedule option 3 only if these packs are moving into a user-facing install flow.
