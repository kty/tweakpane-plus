import { afterEach, describe, expect, it, vi } from "vitest";
import { Pane } from "tweakpane";
import { attach, createPane, type PaneKit } from "../src/index.js";
import { container, drag, humanEdit, shown, uid } from "./helpers.js";

const kits: Array<{ dispose(): void }> = [];
function make<P extends object>(
  config: Omit<Parameters<typeof createPane<P>>[0], "id"> & { id?: string },
): PaneKit<P> {
  const kit = createPane<P>({
    id: uid(),
    container: container(),
    storage: false,
    ...config,
  } as never);
  kits.push(kit);
  return kit;
}
afterEach(() => {
  kits.splice(0).forEach((k) => k.dispose());
  document.body.innerHTML = "";
});

describe("createPane", () => {
  it("returns the pane, the live params object and the ui handle, spread for either destructuring style", () => {
    const params = { speed: 1 };
    const kit = make({ params });
    const { pane, params: p, ui, set } = kit;
    expect(pane).toBeInstanceOf(Pane);
    expect(p).toBe(params);
    expect(ui.pane).toBe(pane);
    expect(ui.params).toBe(params);
    set({ speed: 2 });
    expect(params.speed).toBe(2);
  });

  it("tracks controls added through the ordinary Tweakpane API", () => {
    const rebuild = vi.fn();
    const { pane, params } = make({
      params: { starCount: 10 },
      keys: { starCount: { effect: rebuild } },
    });
    const b = pane.addBinding(params, "starCount");
    humanEdit(b, 20);
    expect(rebuild).toHaveBeenCalledTimes(1);
  });

  it("tracks controls inside folders, nested folders and tab pages", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { a: 1, b: 2, c: 3 },
      keys: { a: { effect }, b: { effect }, c: { effect } },
    });
    const folder = pane.addFolder({ title: "F" });
    const inner = folder.addFolder({ title: "G" });
    const tab = inner.addTab({ pages: [{ title: "One" }, { title: "Two" }] });
    const added = tab.addPage({ title: "Three" });
    humanEdit(folder.addBinding(params, "a"), 5);
    humanEdit(tab.pages[1]!.addBinding(params, "b"), 6);
    humanEdit(added.addBinding(params, "c"), 7);
    expect(effect).toHaveBeenCalledTimes(3);
    expect(params).toEqual({ a: 5, b: 6, c: 7 });
  });

  it("never tracks monitors or bindings to other objects", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { a: 1 },
      keys: { a: { effect } },
    });
    const other = { a: 1 };
    humanEdit(pane.addBinding(other, "a"), 9);
    pane.addBinding(params, "a", { readonly: true });
    expect(effect).not.toHaveBeenCalled();
    expect(params.a).toBe(1);
  });

  it("refuses a second live pane with the same id", () => {
    const id = uid();
    make({ id, params: { a: 1 } });
    expect(() => make({ id, params: { a: 1 } })).toThrow(/already exists/);
  });
});

describe("the edit pipeline", () => {
  it("runs a key's effect for a person's edit and for ui.set alike, updating the widget", () => {
    const rebuild = vi.fn();
    const { pane, params, set } = make({
      params: { seed: 1 },
      keys: { seed: { effect: rebuild } },
    });
    const b = pane.addBinding(params, "seed");
    humanEdit(b, 3);
    set({ seed: 4 }, { label: "Reseed" });
    expect(rebuild).toHaveBeenCalledTimes(2);
    expect(rebuild).toHaveBeenLastCalledWith(params, ["seed"]);
    expect(shown(b)).toBe(4);
  });

  it("ignores a set that changes nothing, comparing by value", () => {
    const effect = vi.fn();
    const { pane, params, set } = make({
      params: { tint: { r: 1, g: 2, b: 3 } },
      keys: { tint: { effect } },
    });
    pane.addBinding(params, "tint");
    set({ tint: { r: 1, g: 2, b: 3 } });
    expect(effect).not.toHaveBeenCalled();
  });

  it("runs each unique effect once per bulk change, in declaration order", () => {
    const calls: string[] = [];
    const rebuild = vi.fn(() => calls.push("rebuild"));
    const recolor = vi.fn(() => calls.push("recolor"));
    const { set } = make({
      params: { a: 1, b: 2, c: 3 },
      keys: {
        a: { effect: rebuild },
        b: { effect: recolor },
        c: { effect: rebuild },
      },
    });
    set({ c: 4, b: 5, a: 6 });
    expect(calls).toEqual(["rebuild", "recolor"]);
  });

  it("skips an effect covered by another in the same batch", () => {
    const resetSim = vi.fn();
    const changeFont = vi.fn();
    const { set } = make({
      params: { font: "a", speed: 1 },
      keys: {
        font: { effect: changeFont, covers: [resetSim] },
        speed: { effect: resetSim },
      },
    });
    set({ font: "b", speed: 2 });
    expect(changeFont).toHaveBeenCalledTimes(1);
    expect(resetSim).not.toHaveBeenCalled();
    set({ speed: 3 });
    expect(resetSim).toHaveBeenCalledTimes(1);
  });

  it('defers an `on: "last"` effect to the end of a drag', () => {
    const heavy = vi.fn();
    const { pane, params } = make({
      params: { size: 1 },
      keys: { size: { effect: heavy, on: "last" } },
    });
    const b = pane.addBinding(params, "size", { min: 0, max: 10 });
    drag(b, [2, 3, 4, 5]);
    expect(heavy).toHaveBeenCalledTimes(1);
    expect(params.size).toBe(5);
  });

  it("runs ordinary effects on every move of a drag", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { size: 1 },
      keys: { size: { effect } },
    });
    drag(pane.addBinding(params, "size", { min: 0, max: 10 }), [2, 3, 4]);
    expect(effect).toHaveBeenCalledTimes(3);
  });

  it("does not hear its own refreshes as human edits", () => {
    const effect = vi.fn();
    const { pane, params, set } = make({
      params: { a: 1 },
      keys: { a: { effect } },
    });
    pane.addBinding(params, "a");
    pane.addBinding(params, "a");
    set({ a: 2 });
    expect(effect).toHaveBeenCalledTimes(1);
  });

  it("produces no phantom changes for colour and point bindings on refresh", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { tint: { r: 10, g: 20, b: 30 }, pos: { x: 0, y: 0 } },
      keys: { tint: { effect }, pos: { effect } },
    });
    pane.addBinding(params, "tint");
    pane.addBinding(params, "pos");
    pane.refresh();
    pane.refresh();
    expect(effect).not.toHaveBeenCalled();
  });

  it("hears a person editing a colour in place", () => {
    const effect = vi.fn();
    const { pane, params } = make({
      params: { tint: { r: 10, g: 20, b: 30 } },
      keys: { tint: { effect } },
    });
    humanEdit(pane.addBinding(params, "tint"), { r: 50, g: 20, b: 30 });
    expect(params.tint).toEqual({ r: 50, g: 20, b: 30 });
    expect(effect).toHaveBeenCalledTimes(1);
  });

  it("keeps other widgets bound to the same key in step with a person's edit", () => {
    const { pane, params } = make({ params: { a: 1 } });
    const one = pane.addBinding(params, "a");
    const two = pane.addBinding(params, "a");
    humanEdit(one, 7);
    expect(shown(two)).toBe(7);
  });

  it("never hands out a reference: params are deep copies of what was set", () => {
    const { params, set } = make({ params: { tint: { r: 1, g: 2, b: 3 } } });
    const mine = { r: 9, g: 9, b: 9 };
    set({ tint: mine });
    mine.r = 0;
    expect(params.tint.r).toBe(9);
  });
});

describe("transactions", () => {
  it("applies every set inside through the pipeline, with widgets updating live", () => {
    const effect = vi.fn();
    const heavy = vi.fn();
    const { pane, params, set, transaction } = make({
      params: { x: 0, y: 0 },
      keys: { x: { effect }, y: { effect: heavy, on: "last" } },
    });
    const bx = pane.addBinding(params, "x");
    transaction("Drag", () => {
      set({ x: 1, y: 1 });
      expect(shown(bx)).toBe(1);
      set({ x: 2, y: 2 });
      expect(heavy).not.toHaveBeenCalled();
    });
    expect(effect).toHaveBeenCalledTimes(2);
    expect(heavy).toHaveBeenCalledTimes(1);
  });

  it("stays open across events with a handle, for a canvas drag", () => {
    const heavy = vi.fn();
    const { set, transaction } = make({
      params: { x: 0 },
      keys: { x: { effect: heavy, on: "last" } },
    });
    const drag = transaction("Move");
    set({ x: 1 });
    set({ x: 2 });
    expect(heavy).not.toHaveBeenCalled();
    drag.end();
    expect(heavy).toHaveBeenCalledTimes(1);
  });

  it("stays open until a returned promise settles", async () => {
    const heavy = vi.fn();
    const { set, transaction } = make({
      params: { x: 0 },
      keys: { x: { effect: heavy, on: "last" } },
    });
    let release!: () => void;
    const done = transaction(
      "Async",
      () => new Promise<void>((r) => (release = r)),
    );
    set({ x: 1 });
    expect(heavy).not.toHaveBeenCalled();
    release();
    await done;
    expect(heavy).toHaveBeenCalledTimes(1);
  });
});

describe("settings at the control", () => {
  it("merges ui.bind settings over the central keys map", () => {
    const central = vi.fn();
    const local = vi.fn();
    const { pane, params, bind } = make({
      params: { a: 1, b: 1 },
      keys: { a: { effect: central } },
    });
    const ba = bind(pane, "a", {}, { effect: local });
    const bb = bind(pane, "b", { label: "Bee" }, { effect: local });
    humanEdit(ba, 2);
    humanEdit(bb, 2);
    expect(central).not.toHaveBeenCalled();
    expect(local).toHaveBeenCalledTimes(2);
  });

  it("types keys against the params object", () => {
    const { set, bind, pane } = make({
      params: { speed: 1 },
      keys: { speed: {} },
    });
    // Compile-time only: tsc checks these lines; they never run.
    const neverRun = () => {
      // @ts-expect-error — not a param
      set({ sped: 2 });
      // @ts-expect-error — not a param
      bind(pane, "sped");
      // @ts-expect-error — not a param
      createPane({ id: "x", params: { speed: 1 }, keys: { sped: {} } });
    };
    expect(neverRun).toBeTypeOf("function");
  });
});

describe("attach", () => {
  it("tracks controls already on a pane created elsewhere, and ones added later", () => {
    const effect = vi.fn();
    const params = { a: 1, b: 2 };
    const pane = new Pane({ container: container() });
    const folder = pane.addFolder({ title: "F" });
    const ba = folder.addBinding(params, "a");
    pane.addBinding(params, "b", { readonly: true });
    const kit = attach(pane, params, {
      id: uid(),
      keys: { a: { effect }, b: { effect } },
      storage: false,
    } as never);
    kits.push(kit);
    humanEdit(ba, 5);
    humanEdit(folder.addBinding(params, "b"), 6);
    expect(effect).toHaveBeenCalledTimes(2);
    kit.dispose();
    expect(pane.element.isConnected).toBe(true);
    pane.dispose();
  });
});

describe("dispose", () => {
  it("removes every listener the kit added and frees the id", () => {
    const effect = vi.fn();
    const id = uid();
    const params = { a: 1 };
    const pane = new Pane({ container: container() });
    const b = pane.addBinding(params, "a");
    const kit = attach(pane, params, {
      id,
      keys: { a: { effect } },
      storage: false,
    } as never);
    kit.dispose();
    humanEdit(b, 2);
    humanEdit(pane.addBinding(params, "a"), 3);
    expect(effect).not.toHaveBeenCalled();
    expect(Object.prototype.hasOwnProperty.call(pane, "addBinding")).toBe(
      false,
    );
    kits.push(attach(pane, params, { id, storage: false } as never));
    pane.dispose();
  });

  it("disposes the pane it created", () => {
    const kit = make({ params: { a: 1 } });
    const el = kit.pane.element;
    kit.dispose();
    expect(el.isConnected).toBe(false);
  });
});
