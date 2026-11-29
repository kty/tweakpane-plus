import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  JSON.parse(localStorage.getItem(`tweakpane-plus:${id}:session`) ?? "null");
const toastText = () => document.querySelector(".tpp-toast")?.textContent;

describe("sessions", () => {
  it("restores values into params before any control exists, so widgets start on them", () => {
    const id = uid();
    const first = make({ id, params: { a: 1, tint: { r: 1, g: 2, b: 3 } } });
    first.set({ a: 7, tint: { r: 9, g: 8, b: 7 } });
    first.dispose();

    const second = make({ id, params: { a: 1, tint: { r: 1, g: 2, b: 3 } } });
    expect(second.params).toEqual({ a: 7, tint: { r: 9, g: 8, b: 7 } });
    expect(shown(second.pane.addBinding(second.params, "a"))).toBe(7);
  });

  it("evaluates params-driven controls against the restored values", () => {
    const id = uid();
    const first = make({ id, params: { mode: "a", n: 1 } });
    first.set({ mode: "b" });
    first.dispose();
    const { pane, params } = make({ id, params: { mode: "a", n: 1 } });
    expect(
      pane.addBinding(params, "n", { hidden: (p) => p.mode === "b" }).hidden,
    ).toBe(true);
  });

  it("does not run effects or add an undo entry when restoring at creation", () => {
    const id = uid();
    const first = make({ id, params: { a: 1 } });
    first.set({ a: 2 });
    first.dispose();
    const effect = vi.fn();
    const second = make({ id, params: { a: 1 }, keys: { a: { effect } } });
    expect(effect).not.toHaveBeenCalled();
    expect(second.undo()).toBe(false);
  });

  it("debounces writes", () => {
    vi.useFakeTimers();
    const id = uid();
    const { pane, params } = make({
      id,
      params: { a: 1 },
      storage: { debounce: 300 },
    });
    humanEdit(pane.addBinding(params, "a"), 2);
    expect(stored(id)).toBeNull();
    vi.advanceTimersByTime(299);
    expect(stored(id)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(stored(id)?.values).toEqual({ a: 2 });
  });

  it("flushes at once when the tab is hidden, and on unload", () => {
    vi.useFakeTimers();
    const id = uid();
    const { set } = make({ id, params: { a: 1 } });
    set({ a: 2 });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    expect(stored(id)?.values).toEqual({ a: 2 });
    set({ a: 3 });
    window.dispatchEvent(new Event("pagehide"));
    expect(stored(id)?.values).toEqual({ a: 3 });
  });

  it("keeps two tools with different ids apart", () => {
    const one = make({ id: uid("one"), params: { a: 1 } });
    const two = make({ id: uid("two"), params: { a: 1 } });
    one.set({ a: 5 });
    one.dispose();
    two.dispose();
    const again = make({ id: uid("three"), params: { a: 1 } });
    expect(again.params.a).toBe(1);
  });

  it("throws on a duplicate id in one app", () => {
    const id = uid();
    make({ id, params: { a: 1 } });
    expect(() => make({ id, params: { a: 1 } })).toThrow(/already exists/);
  });

  it("merges what still fits: unknown keys are ignored, new keys keep their defaults, changed types are dropped", () => {
    const id = uid();
    localStorage.setItem(
      `tweakpane-plus:${id}:session`,
      JSON.stringify({
        version: 1,
        values: { a: 5, gone: 1, mode: 3, tint: { r: 9, g: 9 } },
      }),
    );
    const { params } = make({
      id,
      params: { a: 1, mode: "x", added: true, tint: { r: 1, g: 2, b: 3 } },
    });
    expect(params).toEqual({
      a: 5,
      mode: "x",
      added: true,
      tint: { r: 1, g: 2, b: 3 },
    });
  });

  it("leaves params marked persist: false out of the session", () => {
    vi.useFakeTimers();
    const id = uid();
    const { set } = make({
      id,
      params: { a: 1, paused: false },
      keys: { paused: { persist: false } },
    });
    set({ a: 2, paused: true });
    vi.runAllTimers();
    expect(stored(id)?.values).toEqual({ a: 2 });
  });

  it("lets beforeSave substitute what is written", () => {
    vi.useFakeTimers();
    const id = uid();
    const { set } = make({
      id,
      params: { text: "live" },
      storage: { beforeSave: (v) => ({ ...v, text: "stashed" }) },
    });
    set({ text: "typing…" });
    vi.runAllTimers();
    expect(stored(id)?.values).toEqual({ text: "stashed" });
  });

  it("keeps nothing with storage: false", () => {
    const id = uid();
    const first = make({ id, params: { a: 1 }, storage: false });
    first.set({ a: 2 });
    first.dispose();
    expect(stored(id)).toBeNull();
  });
});

describe("schema versions", () => {
  // The one deliberate exception to testing through the public seam: an old
  // payload is clearest written out by hand.
  it("runs migrate when the stored version differs", () => {
    const id = uid();
    localStorage.setItem(
      `tweakpane-plus:${id}:session`,
      JSON.stringify({ version: 1, values: { starCount: 300 } }),
    );
    const migrate = vi.fn((values: Record<string, unknown>, from: number) => {
      if (from < 2) {
        values.stars = values.starCount;
        delete values.starCount;
      }
      return values;
    });
    const { params } = make({
      id,
      params: { stars: 100 },
      storage: { version: 2, migrate },
    });
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(migrate.mock.calls[0]![1]).toBe(1);
    expect(params.stars).toBe(300);
  });

  it("does not migrate a payload of the current version", () => {
    const id = uid();
    localStorage.setItem(
      `tweakpane-plus:${id}:session`,
      JSON.stringify({ version: 2, values: { stars: 50 } }),
    );
    const migrate = vi.fn((v: Record<string, unknown>) => v);
    const { params } = make({
      id,
      params: { stars: 100 },
      storage: { version: 2, migrate },
    });
    expect(migrate).not.toHaveBeenCalled();
    expect(params.stars).toBe(50);
  });

  it("writes the current version", () => {
    vi.useFakeTimers();
    const id = uid();
    make({ id, params: { a: 1 }, storage: { version: 3 } }).set({ a: 2 });
    vi.runAllTimers();
    expect(stored(id)).toEqual({ version: 3, values: { a: 2 } });
  });

  it("ignores a corrupt payload", () => {
    const id = uid();
    localStorage.setItem(`tweakpane-plus:${id}:session`, "{not json");
    expect(make({ id, params: { a: 1 } }).params.a).toBe(1);
  });
});

describe("storage failure", () => {
  it("toasts once, then runs with saving disabled", () => {
    vi.useFakeTimers();
    const setItem = vi.fn(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const broken = {
      getItem: () => null,
      setItem,
      removeItem: () => {},
    } as unknown as Storage;
    const { set } = make({ params: { a: 1 }, storage: { storage: broken } });
    set({ a: 2 });
    vi.runAllTimers();
    expect(toastText()).toMatch(/Saving is unavailable/);
    document.querySelector(".tpp-toast")!.textContent = "";
    set({ a: 3 });
    vi.runAllTimers();
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(toastText()).toBe("");
  });
});
