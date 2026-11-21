# @kty/tweakpane-plus — design

Decisions from the design interview of 2026-09-15/16. This file is the record; if
the code and this document disagree, one of them is a bug.

## What it is

A private companion library for Tweakpane v4 that packages the four features I
keep re-adding to every prototype — undo/redo, auto-save, presets, per-row reset —
plus the small things that always come with them (Reset all, a toast, a hide key,
mobile collapse). Shipped with a Claude skill that installs and wires it.

**Not Tweakpane plugins.** Tweakpane's plugin API accepts three plugin types only:
`blade`, `input`, `monitor` (`@tweakpane/core` → `plugin/plugin.d.ts`,
`PluginType`). Every one of them adds a new *kind of control*. Nothing here is a
new control: undo, auto-save and presets watch the pane as a whole, and the ↺
button decorates controls that already exist. Real plugins stay an option later,
for genuinely new controls (a curve editor, a gradient picker).

## The core idea

One params object, one `id`, one edit pipeline.

Every path that can change a value — moving a slider, ⌘Z, a ↺ button, applying a
preset, Reset all, a dropped JSON file, host code — goes through the same
function. It knows exactly which keys changed (by deep comparison), runs each
affected effect once, updates the widgets, records one undo entry, and saves.

This replaces the three-way duplication in the current hand-rolled copies, where
each key's rebuild work is written once in the binding's `.on("change")`, once in
undo's `sideEffects` map, and once in the ↺ helper's `onReset`, and kept in sync
by hand.

## Facts established from Tweakpane's source (v4.0.5 / @tweakpane/core 2.0.5)

1. **Plugin types are `blade | input | monitor`.** There is no pane-level plugin
   hook. (`plugin/plugin.d.ts`)
2. **`Pane`, `FolderApi` and `TabPageApi` implement the container API
   separately**, each delegating to an internal `RackApi`. There is no shared
   container prototype to patch, so interception must wrap `addBinding` /
   `addFolder` / `addTab` **per instance**, re-wrapping each container as it is
   created. Nothing of Tweakpane's own classes is modified.
3. **`refresh()` is NOT silent.** `BindingApi.refresh()` → `InputBindingValue.fetch()`
   → `PrimitiveValue.rawValue` setter → emits `change` with `last: true`, whenever
   `prevValue !== value`. Consequences:
   - Programmatic writes followed by `refresh()` DO emit change events. In
     growing-type, the ↺ buttons and preset applies therefore land on the undo
     stack, contrary to that file's comments.
   - The comparison is strict `===`, and colour/point bindings are re-read as
     **fresh objects** on every read, so those bindings emit a change on EVERY
     refresh even when nothing moved.
4. **Object-valued bindings are written in place.** Colour and point converters
   call `target.writeProperty('r', …)` / `('x', …)` rather than replacing the
   object.
5. **`BaseParams` already carries `disabled?: boolean` and `hidden?: boolean`**,
   and every `BladeApi` has `hidden` / `disabled` setters. Widening those to
   `boolean | (params) => boolean` is a pure extension, not a collision.

## Bugs in the current hand-rolled copies that this design fixes

1. **Colours and points are invisible to undo.** Fact 4 means the `{...params}`
   snapshot shares the object, so `prev === now` is always true. → deep clone and
   deep compare.
2. **↺ corrupts the defaults.** `params[key] = defaults[key]` puts the defaults
   object itself into params, which Tweakpane then mutates in place. → the kit
   owns a deep-cloned defaults snapshot and never hands it out by reference.
3. **An applied preset becomes live.** The in-memory preset holds the same object
   the pane subsequently edits.
4. **Change events cannot distinguish human from programmatic** (fact 3), and
   fire spuriously for colours/points. → change events are treated as "a human
   moved a widget" only, and are muted while the kit applies anything itself.
5. **`document.title` as a storage namespace** collides across projects served
   from `localhost:5173`. → `id` is required.

## API

```ts
const { pane, params, ui } = createPane({
  id: "sky",                 // required; storage namespace. Duplicate id throws.
  params: defaultParams,     // deep-cloned as the defaults; ↺ resets to this
  keys: {                    // per-param settings — reads like a schema
    fontName: { effect: changeFont, covers: [rebuild] },
    heavy:    { effect: rebuild, on: "last" },
    paused:   { undo: false, persist: false, presets: false },
  },
  container, title, plugins, // `plugins` register before anything binds
});
```

- `pane` is a plain Tweakpane instance. `pane.addBinding(...)` / `addFolder(...)`
  work exactly as the Tweakpane docs describe, and pick up ↺ buttons and tracking
  automatically via per-instance interception (fact 2).
- `ui.bind(folder, key, opts, settings)` for settings declared at the control.
  Bind-time settings merge over the central `keys` map.
- `hidden` and `disabled` accept `boolean | (params) => boolean`, on controls and
  on `addFolder`; `label` / `title` accept `string | (params) => string`. A plain
  boolean passes straight through to Tweakpane (fact 5). Re-evaluated after every
  change, from the pipeline. `min` / `max` / `step` / `options` stay static —
  Tweakpane cannot change them without rebuilding the control — and passing a
  function there is a type error that says why.
- `ui.set(patch, { label })` — the blessed path for changes made outside the pane
  (keyboard shortcuts, canvas interaction, recipe buttons).
- `ui.transaction(label, fn)` — everything inside becomes ONE undo entry, with
  widgets updating live. This is what makes a canvas drag undoable in one step.
- Also: `ui.undo()`, `ui.redo()`, `ui.reset(key?)`, `ui.forgetSession()`,
  `ui.notify(msg)`, `ui.presets.{save,apply,remove,export}`, `ui.dispose()`.
- `attach(pane, params, opts)` for a pane created elsewhere. `createPane` is the
  documented path, because it can snapshot defaults and restore the session
  *before* the controls exist — which removes the ordering trap in the current
  code (restore must run after defaults are snapshotted but after all bindings
  exist).
- Generic over the params type: key names autocomplete, typos fail to compile.
- Readouts and monitors stay OUT of the params object — everything in params is
  persisted, preset-able and undoable. (growing-type already separates `stats` /
  `hud`.)

## Behaviour

**Effects.** Each unique effect runs once per bulk change, in declaration order.
`covers` lets one effect supersede another (`changeFont` already calls
`resetSim`). Default is to run on every change event; `on: "last"` defers to the
end of a drag for expensive rebuilds. "Changed" means deep-unequal.

**Undo.** Entries are diffs (`{key: {from, to}}`, deep-cloned) plus a label, which
is also what the toast shows. Cap 200. Not persisted across reloads. Bulk actions
(↺, preset apply, Reset all, dropped JSON) are ONE entry each, rather than wiping
history as the current code does.

**Presets.** Three sources in one dropdown:
- saved snapshots (localStorage, full, user-owned);
- code recipes (`presets: { calm: { speed: 2 } }`), applied as a patch; a
  `partial: false` flag makes one replace everything;
- a file-seeded bundle fetched from the RELATIVE path `presets.json` (works under
  subpaths such as GitHub Pages), read-only, silent on 404.
Code and file presets are read-only and are shadowed by a saved preset of the same
name. Export writes the MERGED library, so overwriting `public/presets.json` with
an export never drops seed presets. Drag & drop of a `.json` still applies a
single preset or imports a bundle.

**Storage.** Namespaced by `id`, schema-versioned, with a `migrate(data, from)`
hook for renames. A restored session merges what still fits, silently. A restored
preset merges and toasts what was dropped — presets are work worth telling you
about. Storage failure (private mode, quota) toasts once, then runs with saving
disabled; auto-save failures toast once per session, manual saves toast every
time.

**Reset all** clears the stored session and KEEPS saving (after a reset the live
values are the defaults, so what gets written back is harmless).
`ui.forgetSession()` is the separate "stop remembering me", which does latch off
and says so.

**Keyboard.** The kit registers undo, redo and hide only; each is configurable or
`false`. Hide defaults to `h` and toggles `pane.hidden`, with `hideMode: "class"`
for a CSS-class toggle on the host (so the panel can animate away). The "is the
user typing?" test covers `input`, `textarea`, `select` and contenteditable, and
is exported so host handlers can reuse it.

**UI ownership.** The Presets folder and Reset all are appended automatically,
collapsed, unless placed explicitly with `ui.addPresets(folder)` /
`ui.addActions(folder)`.

**CSS.** Injected from JS (no import step to forget), built from Tweakpane's own
CSS custom properties so it follows the pane theme. Class names are documented as
overridable.

**Misc.** ↺ is skipped silently on controls whose DOM lacks Tweakpane's value
column (third-party plugins such as the textarea one); `debug: true` logs skips.
`readonly` bindings (monitors) are never tracked or decorated. Bindings to objects
other than `params` are never tracked.

## React (`@kty/tweakpane-plus/react`, in v0.1)

`usePane(defaultParams, builder, options)` owns the params object and keeps it across
StrictMode's dev double-mount (sky currently builds a new one per mount and loses
the first). The builder is imperative — the same code a vanilla sketch writes.
`tool.useParam("key")` / `useParam(tool, "key")` (built on `useSyncExternalStore`)
re-renders components that show a value in JSX; render loops read `params` directly
and re-render nothing. A pane left alive under the same id by a hot reload is
disposed and replaced (`hmr: false` makes the duplicate throw instead);
`dispose()` on unmount. See "Changed during implementation" below.

## Project

- Private repo `kty/tweakpane-plus`; package `@kty/tweakpane-plus`; ESM only;
  `private: true`; UNLICENSED — but written as if it were public (nothing
  project-specific in the library).
- Peer dependency `tweakpane@^4`; React optional. Third-party Tweakpane plugins
  are not bundled; pass them via `plugins` so they register before anything binds.
- Subpath exports: root (the kit), `/react`, and each feature standalone
  (`/undo`, `/persist`, `/presets`, `/reset`, `/toast`).
- Build with tsup. **`dist` is committed on tagged releases**: installs are git
  dependencies (`npm i github:kty/tweakpane-plus#v0.1.0`), and a `prepare` build
  is not viable — pnpm 10 blocks dependency build scripts, and the consuming
  monorepo is pnpm 10.29.1.
- Tests: Vitest + happy-dom over the error-prone logic (undo grouping, deep-clone
  isolation, storage migration, preset precedence). GitHub Actions on push.
- Examples: vanilla Vite + p5 (primary), and React (the lifecycle hazards are real
  and only an example catches them).
- Prettier defaults (semicolons, double quotes). `AGENTS.md` for conventions.
- `git init` now; the private GitHub repo gets created when v0.1 is ready to tag.

## Order of work

1. **v0.1** — core + React adapter, tests, both examples.
2. **Port `apps/sky`** (in `a16z-sr007-proper-motion`) on a branch, using
   `pnpm link` while iterating and pinning a tag before merge. This is the real
   validation. growing-type stays untouched for now, but its file-seeded presets
   and its `override` / `beforeSave` hook (persisting a stashed value instead of
   the live one, for typewriter mode) are carried into the library.
3. **v0.2 — the skill**, shipped as a Claude Code plugin inside this repo so it
   versions with the API it documents. It detects Vite / React / pnpm workspaces
   (`pnpm --filter`), installs at a pinned tag, writes the wiring, ports existing
   hand-written panes (folding their `.on("change")` handlers into effects), and
   can bump an existing install to a newer tag.

## Deliberately not adopted

From the sky copy (written by an agent without consultation, so: proposals, not
guidance):
- **latching persistence off after a reset** — it means every later tweak is
  silently unsaved (see Reset all above);
- **`silence()` / `record()`** on the undo controller — `set()` and
  `transaction()` replace them.

Adopted from sky: the `bind(folder, key, opts, effect)` shape, the structural
`ResettableBinding` type (so plugin controls work without Tweakpane's generics),
and code-defined partial presets.

## Changed during implementation (v0.1)

Decisions the code made that this document did not, or made differently. Each
was chosen to keep the spec's intent; revisit any of them freely.

- **Hot reload.** Library code cannot see the consumer's `import.meta.hot`
  (it belongs to whichever module it appears in). Vanilla code passes it in:
  `createPane({ …, hot: import.meta.hot })`. The React adapter relies on React's
  own effect cleanup (Fast Refresh re-runs effects) and, for a module re-run that
  never unmounted, replaces a live pane with the same id instead of throwing
  (`replaceExisting` on `createPane`/`attach`; `hmr: false` turns it off).
- **`useParam` takes the handle**, as `tool.useParam("key")` or
  `useParam(tool, "key")`, rather than reading a React context. No provider to
  forget, and the key stays typed against the params object.
- **Typed containers.** `pane`, its folders and tab pages are typed as
  `PlusPane<P>` / `PlusFolder<P>` / `PlusTabPage<P>`: Tweakpane's own interfaces
  extended with params-aware `addBinding` / `addFolder`, so they still go anywhere a
  `Pane` is expected. `@tweakpane/core` is an optional peer dependency for its types,
  as it already is for Tweakpane.
- **Transactions** also come as a handle, `ui.transaction(label)` → `{ end() }`,
  and accept an async function. A canvas drag spans many events, which a
  synchronous callback cannot.
- **Storage layout.** `tweakpane-plus:<id>:session`, `…:presets` and `…:selected`,
  each JSON with a `version` (the `storage.version` option, default 1). `beforeSave`
  carries growing-type's "persist a stashed value" hook. With `storage: false`,
  presets still work for the session, in memory.
- **Code recipes** are `{ name: patch }`, or `{ name: { values, partial: false } }`
  for a full replacement. The second shape is recognised only when an entry has
  exactly the keys `values` and `partial`.
- **Export** writes seed-file and saved presets, not code recipes: those already
  live in code, and re-exporting them would turn patches into file presets.
- **Start-up never applies a preset.** A returning visitor gets their saved
  values back. A first visit opens on the code's values, whatever presets
  exist. The spec's rule ("otherwise the last-selected preset, otherwise the
  most recent one") was dropped on 2026-11-21: it made the starting look
  depend on the order of `presets.json`, and it made the look jump once that
  file arrived. A remembered preset selection is only shown alongside the
  saved session it belongs to.
- **`forgetSession()`** also clears the remembered preset selection. It keeps the
  preset library, which is the user's own work.
- **"Is the user typing?"** treats checkboxes, radios, buttons, range and colour
  inputs as not typing. Otherwise ⌘Z would stop working after a checkbox click
  leaves focus on it.
- **Reselecting** the already-selected preset is not a change to a `<select>`.
  To re-apply a preset, pick "—" first. Picking "—" also deselects.
- **Presets and Reset all** are appended in a microtask after `createPane`, so the
  author's synchronous setup comes first. Calling `ui.addPresets` / `ui.addActions`
  after that only warns. `appendPanels: false` turns it off.
- **CI** landed with the walking skeleton (#12), not with the release (#11), so the
  parallel lanes merge against a guard.
- **Release.** `pnpm release x.y.z` commits the version bump on the branch, then
  tags a detached commit on top that force-adds `dist/`. The branch never carries
  `dist/`. The tag does, which is what a git install needs.
- **Standalone entries** are `withUndo` / `withPersist` / `withPresets` /
  `withReset(pane, params, { id })` and `createToast(element)`. Each is `attach`
  with only its feature on. The pipeline always comes along.
- **Reset all** also clears the remembered preset, so the panel doesn't name a
  preset the values no longer match.
- **`covers` works within one timing.** During a drag, an `on: "last"` effect
  does not suppress the `"change"` effect it covers, so live feedback keeps
  running until the drag ends. Suppressing it would leave the scene frozen
  mid-drag.
- **A dropped file that names none of the params** (a `package.json`, say) is
  refused as "not a preset" rather than resetting everything.
