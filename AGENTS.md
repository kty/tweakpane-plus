# tweakpane-plus

A private companion library for Tweakpane v4 — undo/redo, auto-save, presets,
per-row reset and the small things that come with them — plus a Claude skill that
installs and wires it into a project.

Read [docs/design.md](docs/design.md) before changing anything: it records every
design decision, the Tweakpane internals they rest on, and the bugs in the
hand-rolled predecessors that this library exists to fix.

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage labels, unchanged: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Conventions

- `pnpm test` (Vitest + happy-dom), `pnpm typecheck` (library, tests and examples), `pnpm build` (tsup → `dist/`), `pnpm examples` (builds the library, then both example apps).
- Prettier defaults (`pnpm format`).
- Tests drive only the public entry points (`createPane`, `attach`, `usePane`) and assert on what a consumer can see. They never import from `src/core/`. The one exception is storage migration, tested by writing the stored payload directly.
- Human edits in tests go through `test/helpers.ts`: `humanEdit` types into the control's DOM; `drag` drives pointer-only controls through Tweakpane's value model with the `last` flag a real gesture carries.
- Features hook into the kit through its seams (`onBinding`, `onFolder`, `onUpdate`, `onCommit`, `transformParams`), not by editing the pipeline.
- Layout: `src/core/` is the pipeline and interception (`kit.ts`), `src/features/` one file per feature, `src/create.ts` wires them into `createPane` / `attach`, `src/react/` the adapter, and `src/{undo,persist,presets,reset,toast}.ts` the standalone entries.
- Releases: `pnpm release x.y.z [--push]` tags a detached commit that carries `dist/`; the branch never does. See README.
- When a decision changes, update `docs/design.md` ("Changed during implementation") in the same commit.
