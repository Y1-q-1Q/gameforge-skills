# Catalog Warning Budget Gate — 2026-05-27 09:19 CST

Branch: `slice/anchor-catalog-warning-budget-gate-20260527`
Review authority: Crown
Purpose: keep GameForge catalog roadmap-pack warnings bounded while preserving the default soft-warning lane.

## Change

- `scripts/validate-catalog-contracts.mjs` now accepts `--max-warnings <n>` and `--max-warnings=<n>`.
- The validator fails when default soft warnings exceed the supplied budget.
- JSON reports now include `readiness.warning_budget.max_warnings` and `readiness.warning_budget.within_budget` when a budget is supplied.
- `package.json` adds `validate:catalog-warning-budget` and routes `npm test` through the bounded warning gate.
- `.github/workflows/ci.yml` runs the catalog contract check with `--max-warnings=8`, so CI catches warning creep before Crown merge.
- `tests/test-catalog-validator-strict.mjs` covers:
  - passing budget at current warning count (`8`),
  - failing budget below current warning count (`7`),
  - missing / invalid CLI values,
  - report fields for both passing and failing budget lanes.

## Current Evidence

Command:

```bash
npm run validate:catalog-warning-budget -- --report docs/reports/catalog-contract-warning-budget-20260527-0718.json
npm test
```

Result:

- Catalog validator passed with `19` skills, `5` packs, `8` known roadmap warnings.
- Warning budget report marked `status: mergeable`, `blocking_errors: 0`, `warning_budget.within_budget: true`.
- Full package tests passed:
  - `npm run validate:catalog-warning-budget`
  - `npm run test:catalog-manifest`
  - `npm run test:catalog-validator-strict`

## Current Known Warning Budget

Budget: **8 warnings maximum**.

Known warnings are still the existing roadmap-pack references:

- `indie-essentials-pack`: `unity-savegame`, `unity-input` in `skills` and `install_order`.
- `mobile-performance-pack`: `unity-memory`, `unity-gpu` in `skills` and `install_order`.

## Crown Decision Options

1. Merge this guard to freeze the current known-warning budget at `8`.
2. Lower the budget after one or more planned skills are implemented or removed from packs.
3. Replace the soft lane with strict pack availability only when roadmap packs are no longer intended to reference planned skills.

Anchor recommendation: merge option 1 now; it prevents warning creep without blocking the existing public roadmap-pack strategy.
