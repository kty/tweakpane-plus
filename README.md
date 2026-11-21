# @kty/tweakpane-plus

Undo/redo, auto-save, presets and a per-row ↺ for [Tweakpane v4](https://tweakpane.github.io/docs/), with the small things that come with them: Reset all, a toast, a hide key and folders that start collapsed on a phone. Every change, whether someone moved a slider, pressed ⌘Z, clicked ↺, loaded a preset or your own code called `ui.set()`, goes through one pipeline. That pipeline runs your rebuild work once, updates the widgets, records one undo entry and saves.

Design record: [docs/design.md](docs/design.md).

## Install

Installs are pinned git tags. Each tag carries a built `dist/`, so nothing builds in your project, and pnpm 10 is happy.

```sh
pnpm add github:kty/tweakpane-plus#v0.1.0 tweakpane
pnpm add -D @tweakpane/core   # types only, as Tweakpane itself recommends
```

Use `npm i github:kty/tweakpane-plus#v0.1.0` if you work with npm. To work against a local checkout while you iterate, use `pnpm link ../tweakpane-plus`, then pin a tag before you merge.

## One call

```ts
import { createPane } from "@kty/tweakpane-plus";

const { pane, params, ui } = createPane({
  id: "sky", // required: namespaces saved state. A duplicate id throws.
  params: {
    starCount: 400,
    seed: 1,
    tint: { r: 230, g: 220, b: 255 },
    mode: "calm",
  },
  keys: {
    starCount: { effect: rebuild, on: "last" }, // expensive: wait for the end of a drag
    seed: { effect: rebuild },
  },
});

// The ordinary Tweakpane API. ↺, undo tracking and auto-save come along.
const field = pane.addFolder({ title: "Field" });
field.addBinding(params, "starCount", { min: 10, max: 2000, step: 10 });
field.addBinding(params, "seed", { min: 1, max: 100, step: 1 });
field.addBinding(params, "tint", { hidden: (p) => p.mode === "night" });

// From anywhere else: a key handler, a canvas, a button.
ui.set({ seed: 4 }, { label: "Reseed" });
```

`createPane` restores the saved session into `params` before you add a single control, so nothing flashes and there is no setup order to get wrong. Both destructuring styles work: `const { pane, ui } = createPane(…)`, or `const ui = createPane(…)` and then `ui.pane`.

Put readouts such as fps or frame time on a separate object. Everything in `params` is persisted, preset-able and undoable.

## The `keys` map

Declare each param's rebuild work once. That declaration holds for every source of change.

| Setting   | Meaning                                                                                 |
| --------- | --------------------------------------------------------------------------------------- |
| `effect`  | `(params, changedKeys) => void`. Runs once per batch, however many of its keys changed. |
| `covers`  | Effects this one already does. They are skipped when this one runs in the same batch.   |
| `on`      | `"change"` (default) or `"last"`, which waits for the end of a drag.                    |
| `undo`    | `false` keeps the param out of history.                                                 |
| `persist` | `false` keeps it out of the saved session.                                              |
| `presets` | `false` keeps it out of saved presets.                                                  |

Effects run in declaration order. A change only counts when the value really changed, compared by value, so colours and points don't fire phantom rebuilds. To declare settings at the control instead, use `ui.bind(folder, "key", bindingOptions, settings)`. Those merge over `keys`.

`hidden` and `disabled` on controls and folders accept `(params) => boolean`, and `label` and `title` accept `(params) => string`. They are re-evaluated after every change. `min`, `max`, `step` and `options` stay static: Tweakpane fixes them when it builds the control, and passing a function there is a compile error that says so.

## The `ui` handle

| Method                                          | What it does                                                                                          |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `set(patch, { label })`                         | Changes params from outside the pane: one undo entry.                                                 |
| `transaction(label, fn)`                        | Everything inside is one undo entry, and widgets update live. Takes an async `fn` too.                |
| `transaction(label)` → `{ end() }`              | The same, held open across events, for a canvas drag.                                                 |
| `undo()` / `redo()`                             | Also on ⌘Z and ⌘⇧Z (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y).                                                    |
| `reset(key)` / `reset()`                        | One param, or everything (Reset all), back to the code defaults.                                      |
| `forgetSession()`                               | Clears the saved session and stops saving until reload.                                               |
| `presets.save / apply / remove / list / export` | The preset library.                                                                                   |
| `addPresets(folder)` / `addActions(folder)`     | Places the Presets controls or the Reset all button yourself. Otherwise they are appended, collapsed. |
| `notify(message)`                               | A toast in the pane's theme.                                                                          |
| `dispose()`                                     | Removes everything the kit added.                                                                     |

`attach(pane, params, { id })` adds the same features to a pane created elsewhere.

## Options

`createPane({ id, params, keys, defaults, container, title, expanded, plugins, … })`, plus:

- `storage: { version, migrate(values, fromVersion), debounce, storage, beforeSave }`, or `false`. Stored under `tweakpane-plus:<id>:session | presets | selected`.
- `presets: { calm: { speed: 2 }, base: { values: {…}, partial: false } }`: code recipes. A recipe is a patch unless `partial: false`.
- `presetsFile`: a read-only seed bundle fetched from the relative path `"presets.json"` (the default), or `false`. Commit an export there to ship directions with the tool. Presets are never applied at start-up: a returning visitor gets their saved values back, and a first visit opens on the values in your code.
- `keyboard: { undo, redo, hide, hideMode: "pane" | "class", hideClass }`, or `false`. Combos look like `"mod+z"`; hide defaults to `h`.
- `toast: { duration, categories: { undo: false, … } }`, or `false`.
- `mobile`: the media query under which every folder starts collapsed (default `"(max-width: 640px)"`), or `false`.
- `resetButtons`, `appendPanels`, `drop`, `session`, all `false` to switch off. `debug: true` logs skipped controls.
- `plugins`: third-party Tweakpane plugins, registered before anything binds.
- `hot: import.meta.hot`: disposes the pane before a hot update re-runs your module.

`isTyping(target)` is exported, so your own key handlers can ignore typing the same way the kit does.

## React

```tsx
import { usePane, useParam } from "@kty/tweakpane-plus/react";

function Tool() {
  const tool = usePane(
    { count: 24, label: "orbit" },
    ({ pane, params }) => {
      pane.addBinding(params, "count", { min: 3, max: 200, step: 1 });
      pane.addBinding(params, "label");
    },
    { id: "orbit", keys: { count: { effect: rebuild } } },
  );
  const label = tool.useParam("label"); // re-renders when label changes, and only then
  return <Canvas params={tool.params} label={label} />; // render loops read tool.params directly
}
```

- The builder is the same imperative code a vanilla sketch writes. It may return a cleanup function.
- The params object lives as long as the component. StrictMode's dev double-mount keeps its values and leaves one pane.
- `useParam(tool, "key")` does the same as `tool.useParam("key")` in a child that received `tool` as a prop.
- `container` takes an element or a ref. A pane left alive under the same id by a hot reload is replaced; `hmr: false` makes that throw instead.
- React is an optional peer dependency. The root entry never imports it.

## Standalone features

Each feature also works on a pane of your own, without the rest:

```ts
import { withUndo } from "@kty/tweakpane-plus/undo";
import { withPersist } from "@kty/tweakpane-plus/persist";
import { withPresets } from "@kty/tweakpane-plus/presets";
import { withReset } from "@kty/tweakpane-plus/reset";
import { createToast } from "@kty/tweakpane-plus/toast";

const ui = withUndo(pane, params, { id: "sky" });
```

The edit pipeline comes along with each one, because it is what makes them correct.

## Styling

The CSS is injected from JS and built from Tweakpane's own custom properties. These class names are stable and safe to override:

- `.tpp-row`: a row that carries a ↺
- `.tpp-reset`: the ↺ button, invisible until its row is hovered
- `.tpp-toast`, with `.tpp-toast-on` while showing
- `.tpp-hidden`: the default class for `hideMode: "class"`

## Development

```sh
pnpm install
pnpm test         # Vitest + happy-dom
pnpm typecheck    # library, tests and both examples
pnpm examples     # builds the library and both example apps
pnpm --filter example-vanilla dev   # Vite + p5, against the source
pnpm --filter example-react dev     # Vite + React (StrictMode), against the source
pnpm release 0.1.0 [--push]         # tags a commit that carries dist/
```
