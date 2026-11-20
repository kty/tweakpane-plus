import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Pane } from "tweakpane";
import { withUndo } from "../src/undo.js";
import { withPersist } from "../src/persist.js";
import { withPresets } from "../src/presets.js";
import { withReset } from "../src/reset.js";
import { createToast } from "../src/toast.js";
import { container, flush, humanEdit, uid } from "./helpers.js";

const cleanups: Array<() => void> = [];
function pane() {
  const p = new Pane({ container: container() });
  cleanups.push(() => p.dispose());
  return p;
}
function track<T extends { dispose(): void }>(kit: T): T {
  cleanups.unshift(() => kit.dispose());
  return kit;
}
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

const press = (key: string, init: KeyboardEventInit = {}) =>
  document.body.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  );

describe("standalone entries", () => {
  it("/undo: undo and redo, nothing else", async () => {
    const p = pane();
    const params = { a: 1 };
    const b = p.addBinding(params, "a");
    const { undo } = track(withUndo(p, params, { id: uid() }));
    humanEdit(b, 4);
    press("z", { metaKey: true });
    expect(params.a).toBe(1);
    expect(undo()).toBe(false);
    press("h");
    expect(p.hidden).toBe(false);
    await flush();
    expect(b.element.querySelector(".tpp-reset")).toBeNull();
    expect(p.element.querySelector(".tp-fldv")).toBeNull();
  });

  it("/persist: restores into an existing pane and saves", () => {
    vi.useFakeTimers();
    const id = uid();
    const p1 = pane();
    const params1 = { a: 1 };
    const first = track(withPersist(p1, params1, { id }));
    first.set({ a: 6 });
    first.dispose();
    const p2 = pane();
    const params2 = { a: 1 };
    const b = p2.addBinding(params2, "a");
    track(withPersist(p2, params2, { id }));
    expect(params2.a).toBe(6);
    expect(
      Number(b.element.querySelector<HTMLInputElement>("input")!.value),
    ).toBe(6);
  });

  it("/presets: stores presets but not the session", async () => {
    vi.stubGlobal("fetch", undefined);
    const id = uid();
    const p = pane();
    const params = { a: 1 };
    const kit = track(withPresets(p, params, { id }));
    kit.set({ a: 3 });
    kit.presets.save("Three");
    kit.dispose();
    expect(localStorage.getItem(`tweakpane-plus:${id}:presets`)).not.toBeNull();
    expect(localStorage.getItem(`tweakpane-plus:${id}:session`)).toBeNull();
    const again = track(withPresets(pane(), { a: 1 }, { id }));
    expect(again.presets.list().map((x) => x.name)).toEqual(["Three"]);
    await flush();
    vi.unstubAllGlobals();
  });

  it("/reset: ↺ buttons that reset to the defaults captured on attach", () => {
    const p = pane();
    const params = { a: 1 };
    const b = p.addBinding(params, "a");
    const effect = vi.fn();
    track(withReset(p, params, { id: uid(), keys: { a: { effect } } }));
    humanEdit(b, 9);
    b.element.querySelector<HTMLButtonElement>(".tpp-reset")!.click();
    expect(params.a).toBe(1);
    expect(effect).toHaveBeenCalledTimes(2);
  });

  it("/toast: a toast without a kit", () => {
    const toast = createToast(document.body);
    toast.show("Hello");
    expect(document.querySelector(".tpp-toast")?.textContent).toBe("Hello");
    toast.dispose();
    expect(document.querySelector(".tpp-toast")).toBeNull();
  });
});
