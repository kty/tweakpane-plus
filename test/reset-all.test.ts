import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPane,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, flush, uid } from "./helpers.js";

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
  vi.useRealTimers();
});

const stored = (id: string) =>
  localStorage.getItem(`tweakpane-plus:${id}:session`);
const toastText = () => document.querySelector(".tpp-toast")?.textContent;
const folderTitles = (root: HTMLElement) =>
  [...root.querySelectorAll(".tp-fldv_t")].map((t) => t.textContent);
const button = (root: HTMLElement, title: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("button.tp-btnv_b")].find(
    (b) => b.textContent === title,
  );

describe("Reset all", () => {
  it("returns every param to its code default, running each affected effect once", async () => {
    const effect = vi.fn();
    const { pane, params, set } = make({
      params: { a: 1, b: 2, tint: { r: 1, g: 2, b: 3 } },
      keys: { a: { effect }, b: { effect } },
    });
    set({ a: 5, b: 6, tint: { r: 9, g: 9, b: 9 } });
    effect.mockClear();
    await flush();
    button(pane.element, "Reset all")!.click();
    expect(params).toEqual({ a: 1, b: 2, tint: { r: 1, g: 2, b: 3 } });
    expect(effect).toHaveBeenCalledTimes(1);
    expect(toastText()).toBe("Reset all");
  });

  it("is a single undo entry", () => {
    const { params, set, reset, undo } = make({ params: { a: 1, b: 2 } });
    set({ a: 5 });
    set({ b: 6 });
    reset();
    undo();
    expect(params).toEqual({ a: 5, b: 6 });
  });

  it("lands on the defaults after a reload, even with a preset selected", async () => {
    const id = uid();
    const first = make({ id, params: { a: 1 } });
    first.set({ a: 4 });
    first.presets.save("Four");
    first.reset();
    expect(first.presets.selected).toBeUndefined();
    first.dispose();
    const second = make({ id, params: { a: 1 } });
    await second.presets.ready();
    expect(second.params.a).toBe(1);
  });

  it("clears the stored session and keeps saving afterwards", () => {
    vi.useFakeTimers();
    const id = uid();
    const { set, reset } = make({ id, params: { a: 1 } });
    set({ a: 5 });
    vi.runAllTimers();
    expect(stored(id)).not.toBeNull();
    reset();
    expect(JSON.parse(stored(id)!).values).toEqual({});
    set({ a: 7 });
    vi.runAllTimers();
    expect(JSON.parse(stored(id)!).values).toEqual({ a: 7 });
  });
});

describe("forgetSession", () => {
  it("clears stored state, stops writing until reload, and says so", () => {
    vi.useFakeTimers();
    const id = uid();
    const { set, forgetSession, params } = make({ id, params: { a: 1 } });
    set({ a: 5 });
    vi.runAllTimers();
    forgetSession();
    expect(stored(id)).toBeNull();
    expect(toastText()).toMatch(/won't be saved/);
    set({ a: 6 });
    vi.runAllTimers();
    expect(stored(id)).toBeNull();
    expect(params.a).toBe(6);
  });
});

describe("panel placement", () => {
  it("appends Presets with Reset all, collapsed, when the author placed neither", async () => {
    const { pane } = make({ params: { a: 1 } });
    await flush();
    expect(folderTitles(pane.element)).toEqual(["Presets"]);
    expect(button(pane.element, "Reset all")).toBeDefined();
  });

  it("appends only what the author did not place", async () => {
    const { pane, addPresets } = make({ params: { a: 1 } });
    addPresets(pane.addFolder({ title: "Mine" }));
    await flush();
    expect(folderTitles(pane.element)).toEqual(["Mine", "Actions"]);

    const other = make({ params: { a: 1 } });
    const tools = other.pane.addFolder({ title: "Tools" });
    other.addActions(tools);
    await flush();
    expect(folderTitles(other.pane.element)).toEqual(["Tools", "Presets"]);
    expect(button(tools.element, "Reset all")).toBeDefined();
  });

  it("appends nothing with appendPanels: false", async () => {
    const { pane } = make({ params: { a: 1 }, appendPanels: false });
    await flush();
    expect(folderTitles(pane.element)).toEqual([]);
  });
});
