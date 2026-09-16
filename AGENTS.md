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
