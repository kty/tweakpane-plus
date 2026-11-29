import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPane,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, humanEdit, shown, uid } from "./helpers.js";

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
  vi.useRealTimers();
});

function resetButton(el: HTMLElement): HTMLButtonElement {
  const button = el.querySelector<HTMLButtonElement>("button.tpp-reset");
  if (!button) throw new Error("no ↺ button on this row");
  return button;
}

describe("the ↺ button", () => {
  it("appears on every row bound to a param, and on no monitor or foreign row", () => {
    const { pane, params } = make({ params: { a: 1, b: "x", c: true } });
    const rows = [
      pane.addBinding(params, "a"),
      pane.addBinding(params, "b"),
      pane.addBinding(params, "c"),
    ];
    const monitor = pane.addBinding(params, "a", { readonly: true });
    const foreign = pane.addBinding({ a: 1 }, "a");
    for (const row of rows)
      expect(row.element.querySelector(".tpp-reset")).not.toBeNull();
    expect(monitor.element.querySelector(".tpp-reset")).toBeNull();
    expect(foreign.element.querySelector(".tpp-reset")).toBeNull();
  });

  it("stays invisible until its row is hovered", () => {
    make({ params: { a: 1 } });
    const css =
      document.getElementById("tweakpane-plus-styles")?.textContent ?? "";
    expect(css).toMatch(/\.tpp-reset\s*\{[^}]*opacity:\s*0;/);
    expect(css).toMatch(/\.tpp-row:hover > \.tpp-reset/);
  });

  it("returns that one param to its code default, runs its effect and updates the widget", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { a: 1, b: 2 },
      keys: { a: { effect } },
    });
    const ba = pane.addBinding(params, "a");
    const bb = pane.addBinding(params, "b");
    humanEdit(ba, 5);
    humanEdit(bb, 6);
    effect.mockClear();
    resetButton(ba.element).click();
    expect(params).toEqual({ a: 1, b: 6 });
    expect(shown(ba)).toBe(1);
    expect(effect).toHaveBeenCalledTimes(1);
  });

  it("returns to the defaults captured at creation, not to later values", () => {
    const params = { a: 1 };
    const kit = make({ params });
    params.a = 99;
    const b = kit.pane.addBinding(params, "a");
    resetButton(b.element).click();
    expect(params.a).toBe(1);
  });

  it("returns to explicit defaults when they are given", () => {
    const { pane, params } = make({ params: { a: 5 }, defaults: { a: 0 } });
    resetButton(pane.addBinding(params, "a").element).click();
    expect(params.a).toBe(0);
  });

  it("can reset a colour or a point again and again without corrupting the default", () => {
    const { pane, params, reset } = make({
      params: { tint: { r: 10, g: 20, b: 30 }, pos: { x: 1, y: 2 } },
    });
    const tint = pane.addBinding(params, "tint");
    const pos = pane.addBinding(params, "pos");
    for (let i = 0; i < 3; i++) {
      humanEdit(tint, { r: 99, g: 98, b: 97 });
      humanEdit(pos, { x: 50, y: 60 });
      resetButton(tint.element).click();
      resetButton(pos.element).click();
      expect(params.tint).toEqual({ r: 10, g: 20, b: 30 });
      expect(params.pos).toEqual({ x: 1, y: 2 });
      // Tweakpane writes colours in place; so might host code.
      params.tint.r = 0;
      params.pos.x = 0;
    }
    reset("tint");
    expect(params.tint).toEqual({ r: 10, g: 20, b: 30 });
  });

  it("can be switched off", () => {
    const { pane, params } = make({ params: { a: 1 }, resetButtons: false });
    expect(
      pane.addBinding(params, "a").element.querySelector(".tpp-reset"),
    ).toBeNull();
  });
});

describe("the toast", () => {
  it("shows a message and dismisses itself", () => {
    vi.useFakeTimers();
    const { notify } = make({ params: { a: 1 }, toast: { duration: 1000 } });
    notify("Saved");
    const toast = document.querySelector<HTMLElement>(".tpp-toast")!;
    expect(toast.textContent).toBe("Saved");
    expect(toast.classList.contains("tpp-toast-on")).toBe(true);
    vi.advanceTimersByTime(1001);
    expect(toast.classList.contains("tpp-toast-on")).toBe(false);
  });

  it("follows the pane's theme", () => {
    const { pane, notify } = make({ params: { a: 1 } });
    pane.element.style.setProperty(
      "--tp-base-background-color",
      "rgb(1, 2, 3)",
    );
    notify("Hi");
    const toast = document.querySelector<HTMLElement>(".tpp-toast")!;
    expect(toast.style.getPropertyValue("--tp-base-background-color")).toBe(
      "rgb(1, 2, 3)",
    );
  });

  it("lets categories be switched off individually", () => {
    const { notify } = make({
      params: { a: 1 },
      toast: { categories: { info: false } },
    });
    notify("quiet");
    expect(document.querySelector(".tpp-toast")).toBeNull();
    notify("loud", "preset");
    expect(document.querySelector(".tpp-toast")?.textContent).toBe("loud");
  });
});

describe("injected styles", () => {
  it("are injected once per document and removed with the last pane, leaving no toast behind", () => {
    const one = make({ params: { a: 1 } });
    const two = make({ params: { a: 1 } });
    one.notify("x");
    two.notify("y");
    expect(document.querySelectorAll("#tweakpane-plus-styles")).toHaveLength(1);
    one.dispose();
    two.dispose();
    expect(document.querySelectorAll("#tweakpane-plus-styles")).toHaveLength(0);
    expect(document.querySelector(".tpp-toast")).toBeNull();
  });
});
