# Catalog Public Category Guard — 2026-05-28 06:59 CST

Branch: `slice/anchor-public-category-guard-20260528-0437`
Review authority: Crown
Purpose: prevent public GameForge skill metadata from drifting into private/premium-only or undefined taxonomy categories while keeping the current roadmap-pack soft-warning lane intact.

## Change

- Added `scripts/catalog-policy.mjs` as the single source for public skill category policy.
- `scripts/validate-catalog-contracts.mjs` now fails any skill whose frontmatter `category` is outside the allowed public taxonomy:
  - `animation`, `architecture`, `audio`, `build`, `design`, `networking`, `rendering`, `testing`, `tools`, `ui`
- `scripts/generate-catalog-manifest.mjs` now publishes the same policy into `catalog/manifest.json` under `policy.allowed_skill_categories`.
- `tests/test-catalog-manifest.mjs` asserts the manifest exposes the policy and does not expose premium-only category metadata.
- `tests/test-catalog-validator-strict.mjs` mutates a temporary fixture category to `monetization` and verifies the validator blocks it with an explicit allowlist error, then restores the fixture.

## Verification

Commands run:

```bash
npm run catalog:generate
npm test
git diff --check
npm run validate:catalog-warning-budget -- --report docs/reports/catalog-public-category-guard-20260528-0659.json
```

Observed report summary:

```json
{
  "ok": true,
  "status": "mergeable",
  "warnings": 8,
  "errors": 0,
  "budget": {
    "max_warnings": 8,
    "within_budget": true
  }
}
```

## Merge Notes

This guard is intentionally narrow: it does not change skill counts, pack counts, or the existing 8 planned-pack roadmap warnings. It only makes the public catalog taxonomy enforceable and machine-readable for downstream docs, dashboards, and Crown review.
