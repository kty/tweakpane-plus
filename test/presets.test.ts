import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPane,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, flush, humanEdit, uid } from "./helpers.js";

const kits: Array<{ dispose(): void }> = [];
function make<P extends object>(
  config: Omit<CreatePaneConfig<P>, "id"> & { id?: string },
): PaneKit<P> {
  const kit = createPane<P>({
    id: uid(),
    container: container(),
    ...config,
  } as CreatePaneConfig<P>);
  kits.push(kit);
  return kit;
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  kits.splice(0).forEach((k) => k.dispose());
  document.body.innerHTML = "";
});

const toastText = () => document.querySelector(".tpp-toast")?.textContent;

/** The Presets controls, found the way a person would: by what they show. */
function panel(root: HTMLElement) {
  const folder = [...root.querySelectorAll<HTMLElement>(".tp-fldv")].find(
    (f) => f.querySelector(".tp-fldv_t")?.textContent === "Presets",
  );
  const scope = folder ?? root;
  const button = (title: string) =>
    [...scope.querySelectorAll<HTMLButtonElement>("button.tp-btnv_b")].find(
      (b) => b.textContent === title,
    )!;
  const select = scope.querySelector<HTMLSelectElement>("select")!;
  return {
    folder,
    options: () => [...select.options].map((o) => o.textContent),
    selected: () => select.selectedOptions[0]?.textContent,
    choose(text: string) {
      const option = [...select.options].find((o) => o.textContent === text)!;
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    },
    typeName(name: string) {
      const input = scope.querySelector<HTMLInputElement>("input.tp-txtv_i")!;
      input.value = name;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    save: () => button("Save").click(),
    update: () => button("Update").click(),
    remove: () => button("Remove").click(),
    disabled: (title: string) => button(title).disabled,
  };
}

describe("the Presets folder", () => {
  it("is appended automatically and collapsed, after the author's own controls", async () => {
    const { pane, params } = make({ params: { a: 1 } });
    pane.addBinding(params, "a");
    await flush();
    const ui = panel(pane.element);
    expect(ui.folder).toBeDefined();
    expect(ui.folder!.classList.contains("tp-fldv-expanded")).toBe(false);
    expect(
      pane.element.querySelector(".tp-rotv_c")!.lastElementChild!.textContent,
    ).toContain("Presets");
  });

  it("is not appended when the author placed it", async () => {
    const { pane, addPresets } = make({ params: { a: 1 } });
    const mine = pane.addFolder({ title: "Looks" });
    addPresets(mine);
    await flush();
    expect(panel(pane.element).folder).toBeUndefined();
    expect(mine.element.querySelector("select")).not.toBeNull();
  });

  it("saves the current state under a typed name, and loads it back from the dropdown", async () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { a: 1, b: 2 },
      keys: { a: { effect }, b: { effect } },
    });
    const ba = pane.addBinding(params, "a");
    await flush();
    const ui = panel(pane.element);
    humanEdit(ba, 5);
    ui.typeName("Bold");
    ui.save();
    expect(toastText()).toBe("Saved preset “Bold”");
    expect(ui.options()).toEqual(["—", "Bold"]);
    humanEdit(ba, 9);
    effect.mockClear();
    ui.choose("—");
    ui.choose("Bold");
    expect(params).toEqual({ a: 5, b: 2 });
    expect(effect).toHaveBeenCalledTimes(1);
  });

  it("updates and removes the selected preset, reflecting it in the dropdown at once", async () => {
    const { pane, params } = make({ params: { a: 1 } });
    const ba = pane.addBinding(params, "a");
    await flush();
    const ui = panel(pane.element);
    ui.typeName("One");
    ui.save();
    humanEdit(ba, 3);
    ui.update();
    expect(toastText()).toBe("Updated preset “One”");
    humanEdit(ba, 7);
    // Picking the selected entry again is no change to a <select>: go via "—".
    ui.choose("—");
    expect(ui.disabled("Update")).toBe(true);
    ui.choose("One");
    expect(params.a).toBe(3);
    ui.remove();
    expect(toastText()).toBe("Removed preset “One”");
    expect(ui.options()).toEqual(["—"]);
    expect(ui.disabled("Remove")).toBe(true);
  });
});

describe("the preset library", () => {
  it("stores a deep-cloned full snapshot that later edits never alter", () => {
    const { pane, params, presets } = make({
      params: { tint: { r: 1, g: 2, b: 3 }, a: 1 },
    });
    const tint = pane.addBinding(params, "tint");
    presets.save("Base");
    humanEdit(tint, { r: 200, g: 2, b: 3 });
    params.tint.g = 100;
    presets.apply("Base");
    expect(params.tint).toEqual({ r: 1, g: 2, b: 3 });
    params.tint.b = 50;
    presets.apply("Base");
    expect(params.tint).toEqual({ r: 1, g: 2, b: 3 });
  });

  it("applies as a single undo entry", () => {
    const { params, presets, set, undo } = make({ params: { a: 1, b: 1 } });
    presets.save("Ones");
    set({ a: 2 });
    set({ b: 2 });
    presets.apply("Ones");
    expect(params).toEqual({ a: 1, b: 1 });
    undo();
    expect(params).toEqual({ a: 2, b: 2 });
  });

  it("remembers the selected preset across reloads, along with the saved values", async () => {
    const id = uid();
    const first = make({ id, params: { a: 1 } });
    first.set({ a: 2 });
    first.presets.save("Keep");
    first.dispose();
    const second = make({ id, params: { a: 1 } });
    await flush();
    expect(second.presets.selected).toBe("Keep");
    expect(panel(second.pane.element).selected()).toBe("Keep");
  });

  it("applies what fits from a preset with params this tool no longer has, and says what it dropped", () => {
    const id = uid();
    const first = make({ id, params: { a: 1, gone: 2 } });
    first.set({ a: 5, gone: 9 });
    first.presets.save("Old");
    first.dispose();
    const { params, presets } = make({ id, params: { a: 1 } });
    params.a = 0;
    presets.apply("Old");
    expect(params.a).toBe(5);
    expect(toastText()).toBe(
      "Preset “Old”: skipped gone (no longer in this tool)",
    );
  });

  it("re-evaluates params-driven controls after applying", () => {
    const { pane, params, presets, set } = make({
      params: { mode: "a", n: 1 },
    });
    const n = pane.addBinding(params, "n", { hidden: (p) => p.mode === "b" });
    presets.save("A");
    set({ mode: "b" });
    expect(n.hidden).toBe(true);
    presets.apply("A");
    expect(n.hidden).toBe(false);
  });

  it("leaves params marked presets: false alone", () => {
    const { params, presets, set } = make({
      params: { a: 1, seed: 1 },
      keys: { seed: { presets: false } },
    });
    presets.save("P");
    set({ a: 2, seed: 2 });
    presets.apply("P");
    expect(params).toEqual({ a: 1, seed: 2 });
  });

  it("toasts every explicit save that fails", () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: () => {},
    } as unknown as Storage;
    const { presets } = make({
      params: { a: 1 },
      storage: { storage: broken },
    });
    expect(presets.save("One")).toBe(false);
    expect(toastText()).toMatch(/Couldn't save/);
    document.querySelector(".tpp-toast")!.textContent = "";
    expect(presets.save("Two")).toBe(false);
    expect(toastText()).toMatch(/Couldn't save/);
    expect(presets.list()).toEqual([]);
  });

  it("keeps presets for the session with storage: false", () => {
    const { params, presets, set } = make({ params: { a: 1 }, storage: false });
    presets.save("Mem");
    set({ a: 4 });
    presets.apply("Mem");
    expect(params.a).toBe(1);
    expect(localStorage.length).toBe(0);
  });
});
