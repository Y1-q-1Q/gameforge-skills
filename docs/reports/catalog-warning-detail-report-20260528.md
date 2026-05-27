# Catalog Warning Detail Report — 2026-05-28 00:37 CST

Branch: `slice/anchor-catalog-warning-detail-report-20260527-1204`
Review authority: Crown
Purpose: make soft catalog warnings machine-readable so downstream dashboards can group roadmap-pack debt by pack, field, and planned skill instead of parsing warning strings.

## Change

- `scripts/validate-catalog-contracts.mjs` now emits `warning_details` alongside the existing human-readable `warnings` array.
- Planned pack-skill soft warnings include structured metadata:
  - `type: planned-pack-skill`
  - `pack`
  - `field` (`skills` or `install_order`)
  - `skill`
- Strict mode continues to convert these cases into blocking errors and leaves `warning_details` empty.
- `tests/test-catalog-validator-strict.mjs` now asserts:
  - default reports expose exactly 8 structured warning details,
  - at least one detail has the expected `pack/field/skill` tuple,
  - strict reports expose an empty `warning_details` array,
  - warning-budget failure reports preserve structured warning details for diagnosis.

## Verification

Commands run:

```bash
npm run validate:catalog-warning-budget -- --report docs/reports/catalog-contract-warning-detail-20260528-0037.json
npm test
```

Observed report summary:

```json
{
  "ok": true,
  "status": "mergeable",
  "warnings": 8,
  "details": 8,
  "first": {
    "message": "indie-essentials-pack: pack references unavailable/planned skill 'unity-savegame'",
    "type": "planned-pack-skill",
    "pack": "indie-essentials-pack",
    "field": "skills",
    "skill": "unity-savegame"
  }
}
```

Full package test result: passed.

## Merge Notes

This is a follow-up to the warning-budget gate commit `ee4a544`. It does not change warning counts or strict-mode policy; it only makes warning evidence structured for review and future automation.
