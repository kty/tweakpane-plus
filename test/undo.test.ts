import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createPane,
  isTyping,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, drag, humanEdit, shown, uid } from "./helpers.js";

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

function press(
  key: string,
  init: KeyboardEventInit = {},
  target: EventTarget = document.body,
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}
const toastText = () => document.querySelector(".tpp-toast")?.textContent;

describe("undo and redo", () => {
  it("⌘Z and ⌘⇧Z undo and redo a person's edit, with the Ctrl equivalents too", () => {
    const { pane, params } = make({ params: { a: 1 } });
    const b = pane.addBinding(params, "a");
    humanEdit(b, 2);
    press("z", { metaKey: true });
    expect(params.a).toBe(1);
    expect(shown(b)).toBe(1);
    press("z", { metaKey: true, shiftKey: true });
    expect(params.a).toBe(2);
    press("z", { ctrlKey: true });
    expect(params.a).toBe(1);
    press("y", { ctrlKey: true });
    expect(params.a).toBe(2);
  });

  it("re-runs the param's effect on undo and redo", () => {
    const effect = vi.fn();
    const { pane, params, undo, redo } = make({
      params: { a: 1 },
      keys: { a: { effect } },
    });
    humanEdit(pane.addBinding(params, "a"), 2);
    effect.mockClear();
    undo();
    redo();
    expect(effect).toHaveBeenCalledTimes(2);
  });

  it("undoes colours and points, which Tweakpane edits in place", () => {
    const { pane, params, undo } = make({
      params: { tint: { r: 1, g: 2, b: 3 }, pos: { x: 0, y: 0 } },
    });
    humanEdit(pane.addBinding(params, "tint"), { r: 100, g: 2, b: 3 });
    humanEdit(pane.addBinding(params, "pos"), { x: 5, y: 0 });
    undo();
    expect(params.pos).toEqual({ x: 0, y: 0 });
    undo();
    expect(params.tint).toEqual({ r: 1, g: 2, b: 3 });
  });

  it("records a whole slider drag as one entry", () => {
    const { pane, params, undo } = make({ params: { a: 0 } });
    drag(pane.addBinding(params, "a", { min: 0, max: 10 }), [1, 2, 3, 4]);
    expect(undo()).toBe(true);
    expect(params.a).toBe(0);
    expect(undo()).toBe(false);
  });

  it("records a ↺ click as one entry", () => {
    const { pane, params, undo } = make({ params: { a: 1 } });
    const b = pane.addBinding(params, "a");
    humanEdit(b, 5);
    b.element.querySelector<HTMLButtonElement>(".tpp-reset")!.click();
    expect(params.a).toBe(1);
    undo();
    expect(params.a).toBe(5);
  });

  it("records a transaction as one entry, and ui.set with its label", () => {
    const { params, set, transaction, undo } = make({ params: { x: 0, y: 0 } });
    transaction("Drag on canvas", () => {
      for (let i = 1; i <= 5; i++) set({ x: i, y: i * 2 });
    });
    set({ x: 9 }, { label: "Reseed" });
    undo();
    expect(toastText()).toBe("Undo: Reseed");
    undo();
    expect(toastText()).toBe("Undo: Drag on canvas");
    expect(params).toEqual({ x: 0, y: 0 });
  });

  it("names a person's edit after the control's label in the toast", () => {
    const { pane, params, undo, redo } = make({ params: { a: 1 } });
    humanEdit(pane.addBinding(params, "a", { label: "Amount" }), 2);
    undo();
    expect(toastText()).toBe("Undo: Amount");
    redo();
    expect(toastText()).toBe("Redo: Amount");
  });

  it("keeps entries as private copies", () => {
    const { pane, params, undo, redo } = make({
      params: { tint: { r: 1, g: 2, b: 3 } },
    });
    humanEdit(pane.addBinding(params, "tint"), { r: 9, g: 2, b: 3 });
    params.tint.r = 50; // host code scribbling on the live object
    undo();
    expect(params.tint).toEqual({ r: 1, g: 2, b: 3 });
    redo();
    expect(params.tint).toEqual({ r: 9, g: 2, b: 3 });
  });

  it("clears the redo stack on a fresh edit", () => {
    const { pane, params, undo, redo } = make({ params: { a: 1 } });
    const b = pane.addBinding(params, "a");
    humanEdit(b, 2);
    undo();
    humanEdit(b, 3);
    expect(redo()).toBe(false);
    expect(params.a).toBe(3);
  });

  it("caps history", () => {
    const { set, undo } = make({ params: { a: 0 }, undo: { limit: 3 } });
    for (let i = 1; i <= 5; i++) set({ a: i });
    let count = 0;
    while (undo()) count++;
    expect(count).toBe(3);
  });

  it("caps at 200 entries by default", () => {
    const { set, undo } = make({ params: { a: 0 } });
    for (let i = 1; i <= 250; i++) set({ a: i });
    let count = 0;
    while (undo()) count++;
    expect(count).toBe(200);
  });

  it("leaves params marked undo: false out of history", () => {
    const { set, undo, params } = make({
      params: { a: 0, paused: false },
      keys: { paused: { undo: false } },
    });
    set({ paused: true });
    set({ a: 1, paused: false });
    undo();
    expect(params).toEqual({ a: 0, paused: false });
    expect(undo()).toBe(false);
  });

  it("starts with empty history in a new pane", () => {
    const id = uid();
    const first = make({ id, params: { a: 0 } });
    first.set({ a: 1 });
    first.dispose();
    const second = make({ id, params: { a: 0 } });
    expect(second.undo()).toBe(false);
  });

  it("re-evaluates params-driven controls after undo", () => {
    const { pane, params, set, undo } = make({ params: { mode: "a", n: 1 } });
    const n = pane.addBinding(params, "n", { hidden: (p) => p.mode === "b" });
    set({ mode: "b" });
    expect(n.hidden).toBe(true);
    undo();
    expect(n.hidden).toBe(false);
  });

  it("is ignored while the user is typing in a field", () => {
    const { set, params } = make({ params: { a: 0 } });
    set({ a: 1 });
    const input = document.createElement("input");
    document.body.appendChild(input);
    const event = press("z", { metaKey: true }, input);
    expect(params.a).toBe(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it("can have its shortcuts reassigned or switched off", () => {
    const { set, params } = make({
      params: { a: 0 },
      keyboard: { undo: "u", redo: false },
    });
    set({ a: 1 });
    press("z", { metaKey: true });
    expect(params.a).toBe(1);
    press("u");
    expect(params.a).toBe(0);
    press("z", { metaKey: true, shiftKey: true });
    expect(params.a).toBe(0);
  });
});

describe("isTyping", () => {
  it("covers text inputs, textareas, selects and contenteditable, not checkboxes or buttons", () => {
    const el = (html: string) => {
      const host = document.createElement("div");
      host.innerHTML = html;
      document.body.appendChild(host);
      return host.firstElementChild as HTMLElement;
    };
    expect(isTyping(el("<input>"))).toBe(true);
    expect(isTyping(el('<input type="number">'))).toBe(true);
    expect(isTyping(el("<textarea></textarea>"))).toBe(true);
    expect(isTyping(el("<select></select>"))).toBe(true);
    expect(
      isTyping(
        el('<div contenteditable="true"><b>x</b></div>').firstElementChild,
      ),
    ).toBe(true);
    expect(isTyping(el('<input type="checkbox">'))).toBe(false);
    expect(isTyping(el("<button></button>"))).toBe(false);
    expect(isTyping(document.body)).toBe(false);
  });
});
