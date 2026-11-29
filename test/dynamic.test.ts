import { afterEach, describe, expect, it } from "vitest";
import {
  createPane,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, humanEdit, uid } from "./helpers.js";

const kits: Array<{ dispose(): void }> = [];
function make<P extends object>(
  config: Omit<CreatePaneConfig<P>, "id"> & { id?: string },
): PaneKit<P> {
  const kit = createPane<P>({
    id: uid(),
    container: container(),
    storage: false,
    ...config,
  } as CreatePaneConfig<P>);
  kits.push(kit);
  return kit;
}
afterEach(() => {
  kits.splice(0).forEach((k) => k.dispose());
  document.body.innerHTML = "";
});

const label = (el: HTMLElement) => el.querySelector(".tp-lblv_l")?.textContent;
const title = (el: HTMLElement) => el.querySelector(".tp-fldv_t")?.textContent;

describe("params-driven controls", () => {
  it("evaluates hidden, disabled and label functions when the control is built", () => {
    const { pane, params } = make({ params: { mode: "a", n: 1 } });
    const b = pane.addBinding(params, "n", {
      hidden: (p) => p.mode === "b",
      disabled: (p) => p.mode === "a",
      label: (p) => `n (${p.mode})`,
    });
    expect(b.hidden).toBe(false);
    expect(b.disabled).toBe(true);
    expect(label(b.element)).toBe("n (a)");
  });

  it("re-evaluates after a person's edit", () => {
    const { pane, params } = make({ params: { mode: "a", n: 1 } });
    const mode = pane.addBinding(params, "mode", {
      options: { a: "a", b: "b" },
    });
    const n = pane.addBinding(params, "n", { hidden: (p) => p.mode === "b" });
    humanEdit(mode, "b");
    expect(n.hidden).toBe(true);
  });

  it("re-evaluates after ui.set and after ↺", () => {
    const { pane, params, set } = make({ params: { mode: "a", n: 1 } });
    const n = pane.addBinding(params, "n", {
      disabled: (p) => p.mode === "b",
      label: (p) => p.mode,
    });
    set({ mode: "b" });
    expect(n.disabled).toBe(true);
    expect(label(n.element)).toBe("b");
    const modeRow = pane.addBinding(params, "mode");
    modeRow.element.querySelector<HTMLButtonElement>(".tpp-reset")!.click();
    expect(n.disabled).toBe(false);
    expect(label(n.element)).toBe("a");
  });

  it("works on folders, with title as a function", () => {
    const { pane, params, set } = make({ params: { mode: "a" } });
    const folder = pane.addFolder({
      title: (p) => `Mode ${p.mode}`,
      hidden: (p) => p.mode === "c",
    });
    expect(title(folder.element)).toBe("Mode a");
    set({ mode: "c" });
    expect(folder.hidden).toBe(true);
    expect(title(folder.element)).toBe("Mode c");
  });

  it("passes plain booleans and strings straight through to Tweakpane", () => {
    const { pane, params, set } = make({ params: { n: 1 } });
    const b = pane.addBinding(params, "n", {
      hidden: true,
      disabled: false,
      label: "Count",
    });
    const f = pane.addFolder({ title: "Plain", disabled: true });
    expect(b.hidden).toBe(true);
    expect(label(b.element)).toBe("Count");
    expect(f.disabled).toBe(true);
    set({ n: 2 });
    expect(b.hidden).toBe(true);
  });

  it("stops evaluating a control once it is disposed", () => {
    const { pane, params, set } = make({ params: { n: 1 } });
    let calls = 0;
    const b = pane.addBinding(params, "n", { hidden: () => (calls++, false) });
    b.dispose();
    const before = calls;
    set({ n: 2 });
    expect(calls).toBe(before);
  });

  it("refuses functions for min, max, step and options at compile time", () => {
    const { pane, params } = make({ params: { n: 1, s: "a" } });
    // Compile-time only: tsc checks these lines; they never run.
    const neverRun = () => {
      // @ts-expect-error — min cannot follow params
      pane.addBinding(params, "n", { min: () => 0 });
      // @ts-expect-error — max cannot follow params
      pane.addBinding(params, "n", { max: (p: typeof params) => p.n });
      // @ts-expect-error — step cannot follow params
      pane.addBinding(params, "n", { step: () => 1 });
      // @ts-expect-error — options cannot follow params
      pane.addBinding(params, "s", { options: () => ({ a: "a" }) });
      // Still fine: plain values and Tweakpane's own params.
      pane.addBinding(params, "n", { min: 0, max: 2, step: 1, view: "slider" });
      pane.addBinding(params, "n", { readonly: true, interval: 100 });
    };
    expect(neverRun).toBeTypeOf("function");
  });
});
