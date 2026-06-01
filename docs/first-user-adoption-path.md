# First User Adoption Path

This is the public, no-login adoption path for a Unity developer who wants to try GameForge Skills before any premium handoff. Keep this page implementation-neutral: it should work for OpenClaw, Claude Code, Codex CLI, or any Agent Skills-compatible runner.

## Target user

A Unity developer with a concrete production pain:

- frame pacing or GC spikes on mobile;
- Addressables or HybridCLR rollout uncertainty;
- multiplayer architecture questions before a prototype hardens;
- a solo/indie project that needs shippable defaults instead of a large framework.

## Conversion loop

1. **Pick one pain, not the whole catalog.** Start with the smallest relevant skill or pack.
2. **Install/copy only that slice.** Avoid forcing users to ingest every skill on the first run.
3. **Run one evidence prompt.** Ask the agent to produce a diagnosis, checklist, or architecture decision record from project facts.
4. **Apply one low-risk change.** Prefer reversible config, docs, or instrumentation before source rewrites.
5. **Re-measure or review.** Capture the before/after evidence that tells the user whether GameForge helped.
6. **Upgrade only when repetition appears.** Premium packaging should be positioned around automation, validation gates, and repeatable reports—not hidden basic knowledge.

## Recommended first slices

| User situation | Start here | First outcome |
|---|---|---|
| Mobile stutter, GC spikes, thermal issues | `packs/unity-performance-starter` | A profiler-backed diagnosis report and validation plan |
| Large mobile live-ops project | `packs/multiplayer-hotupdate` | Assembly/versioning risk map for netcode + hot-update |
| Solo developer trying to ship | `packs/indie-essentials-pack` | Scope-safe architecture and release polish checklist |
| Existing MonoBehaviour bottlenecks | `packs/ecs-migration-pack` | Migration priority matrix with low-risk first systems |
| Specific Unity subsystem question | One `skills/unity-*` directory | Focused implementation guidance without pack overhead |

## Example first prompt

```text
Use the GameForge Unity performance starter pack.
Project facts:
- Unity version: 2022.3 LTS
- Target: Android mid-range devices
- Symptom: 80-120ms spikes every 8-12 seconds in combat
- Evidence available: Profiler CPU timeline screenshot, Memory module snapshot, device model list

Produce:
1. a likely bottleneck classification,
2. the next three measurements to collect,
3. one low-risk fix to try first,
4. a before/after validation checklist.
Do not rewrite gameplay code until the evidence supports it.
```

## Evidence users should keep

- Unity version and render pipeline;
- target device class and OS;
- profiler trace or screenshot;
- current frame time, memory, loading, or network baseline;
- one accepted change and one rejected change with reasons.

## Premium handoff boundary

Free skills should give a user a useful first answer. Premium becomes relevant when the user needs:

- repeatable profiler/report automation;
- CI release gates for performance or catalog policy;
- team-wide templates and operator dashboards;
- private project adaptation, licensing, or support.

Do not blur this boundary in public catalog docs: public skills stay Apache-2.0, while paid/private offerings must be packaged outside the public skill catalog policy.
