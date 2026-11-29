import { StrictMode, useEffect, useRef, type ReactNode } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePane, useParam, type PaneHandle } from "../src/react/index.js";
import { humanEdit, uid } from "./helpers.js";

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const panes = () => document.querySelectorAll(".tp-rotv").length;

describe("usePane", () => {
  it("creates the pane on mount and disposes it on unmount", () => {
    const id = uid();
    function Tool() {
      usePane(
        { a: 1 },
        ({ pane, params }) => void pane.addBinding(params, "a"),
        { id, storage: false },
      );
      return null;
    }
    const { unmount } = render(<Tool />);
    expect(panes()).toBe(1);
    unmount();
    expect(panes()).toBe(0);
  });

  it("keeps one params object across StrictMode's double mount, with values set before the remount, and one pane", () => {
    const seen: object[] = [];
    let builds = 0;
    function Tool() {
      const { params } = usePane(
        { a: 1 },
        ({ pane, params, set }) => {
          seen.push(params);
          pane.addBinding(params, "a");
          if (++builds === 1) set({ a: 5 });
        },
        { id: uid(), storage: false },
      );
      return <span data-testid="a">{params.a}</span>;
    }
    render(
      <StrictMode>
        <Tool />
      </StrictMode>,
    );
    expect(builds).toBe(2);
    expect(seen[0]).toBe(seen[1]);
    expect((seen[1] as { a: number }).a).toBe(5);
    expect(panes()).toBe(1);
    const input = document.querySelector<HTMLInputElement>(
      ".tp-rotv input.tp-txtv_i",
    )!;
    expect(Number(input.value)).toBe(5);
  });

  it("runs the builder's cleanup before disposing", () => {
    const order: string[] = [];
    function Tool() {
      usePane({ a: 1 }, () => () => order.push("cleanup"), {
        id: uid(),
        storage: false,
      });
      return null;
    }
    const { unmount } = render(<Tool />);
    unmount();
    expect(order).toEqual(["cleanup"]);
  });

  it("places the pane in a container ref", () => {
    function Tool() {
      const host = useRef<HTMLDivElement>(null);
      usePane({ a: 1 }, () => {}, {
        id: uid(),
        storage: false,
        container: host,
      });
      return <div data-testid="host" ref={host} />;
    }
    const { getByTestId } = render(<Tool />);
    expect(getByTestId("host").querySelector(".tp-rotv")).not.toBeNull();
  });
});

describe("useParam", () => {
  it("re-renders only the components that use the param that changed", () => {
    const renders = { a: 0, b: 0, parent: 0 };
    let handle!: PaneHandle<{ a: number; b: number }>;
    function A({ tool }: { tool: typeof handle }) {
      renders.a++;
      return <span data-testid="a">{tool.useParam("a")}</span>;
    }
    function B({ tool }: { tool: typeof handle }) {
      renders.b++;
      return <span>{useParam(tool, "b")}</span>;
    }
    const MemoA = (props: { tool: typeof handle }) => <A {...props} />;
    function Parent({ children }: { children?: ReactNode }) {
      renders.parent++;
      handle = usePane({ a: 1, b: 1 }, () => {}, { id: uid(), storage: false });
      return (
        <>
          <MemoA tool={handle} />
          <B tool={handle} />
          {children}
        </>
      );
    }
    const { getByTestId } = render(<Parent />);
    const before = { ...renders };
    act(() => handle.ui.set({ a: 2 }));
    expect(getByTestId("a").textContent).toBe("2");
    expect(renders.a).toBe(before.a + 1);
    expect(renders.b).toBe(before.b);
    expect(renders.parent).toBe(before.parent);
  });

  it("follows a person's edit at the pane, including colours edited in place", () => {
    let handle!: PaneHandle<{ tint: { r: number; g: number; b: number } }>;
    function Swatch() {
      handle = usePane(
        { tint: { r: 1, g: 2, b: 3 } },
        ({ pane, params }) => void pane.addBinding(params, "tint"),
        { id: uid(), storage: false },
      );
      const tint = handle.useParam("tint");
      return <span data-testid="r">{tint.r}</span>;
    }
    const { getByTestId } = render(<Swatch />);
    const row = document.querySelector<HTMLElement>(".tp-rotv .tp-lblv")!;
    act(() => humanEdit({ element: row } as never, { r: 99, g: 2, b: 3 }));
    expect(getByTestId("r").textContent).toBe("99");
  });

  it("is not needed for render loops: reading params directly re-renders nothing", () => {
    let renders = 0;
    let frame = -1;
    let handle!: PaneHandle<{ speed: number }>;
    function Loop() {
      renders++;
      handle = usePane({ speed: 1 }, () => {}, { id: uid(), storage: false });
      useEffect(() => {
        frame = handle.params.speed;
      });
      return null;
    }
    render(<Loop />);
    const before = renders;
    act(() => handle.ui.set({ speed: 3 }));
    expect(renders).toBe(before);
    expect(handle.params.speed).toBe(3);
    expect(frame).toBe(1);
  });
});

describe("hot reload", () => {
  it("replaces a pane left behind under the same id instead of keeping two", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = uid();
    function Tool() {
      usePane({ a: 1 }, () => {}, { id, storage: false });
      return null;
    }
    render(<Tool />);
    render(<Tool />);
    expect(panes()).toBe(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("replacing the live pane"),
    );
  });

  it("throws on the duplicate instead with hmr: false", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = uid();
    function Tool() {
      usePane({ a: 1 }, () => {}, { id, storage: false, hmr: false });
      return null;
    }
    render(<Tool />);
    expect(() => render(<Tool />)).toThrow(/already exists/);
  });
});
