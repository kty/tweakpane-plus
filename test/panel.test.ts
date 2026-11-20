import { afterEach, describe, expect, it, vi } from "vitest";
import { Pane } from "tweakpane";
import {
  attach,
  createPane,
  type CreatePaneConfig,
  type PaneKit,
} from "../src/index.js";
import { container, uid } from "./helpers.js";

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
  vi.restoreAllMocks();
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

function screen(matches: boolean) {
  const queries: string[] = [];
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    queries.push(query);
    return { matches, media: query } as MediaQueryList;
  });
  return queries;
}

describe("keyboard", () => {
  it("registers undo, redo and hide only", () => {
    make({ params: { a: 1 } });
    for (const key of ["r", "s", "p", " ", "Escape", "ArrowUp", "1"]) {
      expect(press(key).defaultPrevented).toBe(false);
      expect(press(key, { metaKey: true }).defaultPrevented).toBe(false);
    }
    expect(press("h").defaultPrevented).toBe(true);
  });

  it("hides the panel with h, toggling Tweakpane's own hidden state", () => {
    const { pane } = make({ params: { a: 1 } });
    press("h");
    expect(pane.hidden).toBe(true);
    press("h");
    expect(pane.hidden).toBe(false);
  });

  it('toggles a class on the host container with hideMode: "class"', () => {
    const host = container();
    const { pane } = make({
      params: { a: 1 },
      container: host,
      keyboard: { hideMode: "class" },
    });
    press("h");
    expect(host.classList.contains("tpp-hidden")).toBe(true);
    expect(pane.hidden).toBe(false);
    press("h");
    expect(host.classList.contains("tpp-hidden")).toBe(false);
  });

  it("takes another key, a custom class, or false", () => {
    const host = container();
    const { pane } = make({
      params: { a: 1 },
      container: host,
      keyboard: { hide: "`", hideMode: "class", hideClass: "away" },
    });
    press("h");
    expect(host.classList.contains("away")).toBe(false);
    press("`");
    expect(host.classList.contains("away")).toBe(true);
    const other = make({ params: { a: 1 }, keyboard: { hide: false } });
    press("h");
    expect(other.pane.hidden).toBe(false);
    expect(pane.hidden).toBe(false);
  });

  it("registers nothing with keyboard: false", () => {
    const { pane, set, params } = make({ params: { a: 1 }, keyboard: false });
    set({ a: 2 });
    press("h");
    press("z", { metaKey: true });
    expect(pane.hidden).toBe(false);
    expect(params.a).toBe(2);
  });

  it("ignores shortcuts while focus is in a field", () => {
    const { pane } = make({ params: { a: 1 } });
    for (const html of [
      "<input>",
      "<textarea></textarea>",
      "<select></select>",
      '<div contenteditable="true"></div>',
    ]) {
      const host = document.createElement("div");
      host.innerHTML = html;
      document.body.appendChild(host);
      press("h", {}, host.firstElementChild!);
    }
    expect(pane.hidden).toBe(false);
  });

  it("stops listening on dispose", () => {
    const kit = make({ params: { a: 1 } });
    kit.dispose();
    expect(press("h").defaultPrevented).toBe(false);
  });
});

describe("small screens", () => {
  it("start every folder collapsed", () => {
    screen(true);
    const { pane } = make({ params: { a: 1 } });
    const one = pane.addFolder({ title: "One" });
    const two = one.addFolder({ title: "Two", expanded: true });
    expect(one.expanded).toBe(false);
    expect(two.expanded).toBe(false);
  });

  it("collapse the folders of a pane passed to attach", () => {
    screen(true);
    const pane = new Pane({ container: container() });
    const params = { a: 1 };
    const one = pane.addFolder({ title: "One" });
    const two = one.addFolder({ title: "Two" });
    one.addBinding(params, "a");
    kits.push(attach(pane, params, { id: uid(), storage: false }));
    kits.push(pane);
    expect(one.expanded).toBe(false);
    expect(two.expanded).toBe(false);
  });

  it("leave folders as authored on a large screen", () => {
    screen(false);
    const { pane } = make({ params: { a: 1 } });
    expect(pane.addFolder({ title: "One" }).expanded).toBe(true);
    expect(pane.addFolder({ title: "Two", expanded: false }).expanded).toBe(
      false,
    );
  });

  it("use an overridable media query, or none", () => {
    const queries = screen(true);
    const { pane } = make({ params: { a: 1 }, mobile: "(max-width: 400px)" });
    pane.addFolder({ title: "One" });
    expect(queries).toContain("(max-width: 400px)");
    const off = make({ params: { a: 1 }, mobile: false });
    expect(off.pane.addFolder({ title: "Two" }).expanded).toBe(true);
  });
});
