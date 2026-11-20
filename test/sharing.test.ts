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

let base: HTMLBaseElement;
beforeEach(() => {
  localStorage.clear();
  base = document.createElement("base");
  base.href = "http://localhost:5173/tools/sky/";
  document.head.appendChild(base);
});
afterEach(() => {
  kits.splice(0).forEach((k) => k.dispose());
  document.body.innerHTML = "";
  base.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const toastText = () => document.querySelector(".tpp-toast")?.textContent;

function serve(files: Record<string, unknown>) {
  const fetch = vi.fn(async (url: string) => {
    const path = new URL(url).pathname;
    if (!(path in files)) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify(files[path]), { status: 200 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const noFile = () => serve({});

function dropFile(name: string, text: string) {
  const file = new File([text], name, { type: "application/json" });
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", {
    value: { types: ["Files"], files: [file] },
  });
  window.dispatchEvent(event);
}
async function settle() {
  for (let i = 0; i < 5; i++) await flush();
}

describe("code recipes", () => {
  it("apply as a patch, touching only the keys they name", () => {
    noFile();
    const { params, set, presets } = make({
      params: { speed: 1, grain: true },
      presets: { calm: { speed: 0.2 } },
    });
    set({ grain: false });
    presets.apply("calm");
    expect(params).toEqual({ speed: 0.2, grain: false });
  });

  it("replace everything with partial: false", () => {
    noFile();
    const { params, set, presets } = make({
      params: { speed: 1, grain: true },
      presets: { base: { values: { speed: 3 }, partial: false } },
    });
    set({ grain: false });
    presets.apply("base");
    expect(params).toEqual({ speed: 3, grain: true });
  });

  it("cannot be removed, and are shadowed by a saved preset of the same name", () => {
    noFile();
    const { params, set, presets } = make({
      params: { speed: 1 },
      presets: { calm: { speed: 0.2 } },
    });
    expect(presets.remove("calm")).toBe(false);
    expect(toastText()).toBe("“calm” is built in and can't be removed");
    set({ speed: 5 });
    presets.save("calm");
    expect(presets.list()).toEqual([
      { name: "calm", source: "saved", partial: false },
    ]);
    set({ speed: 1 });
    presets.apply("calm");
    expect(params.speed).toBe(5);
    presets.remove("calm");
    expect(presets.list()).toEqual([
      { name: "calm", source: "code", partial: true },
    ]);
  });
});

describe("the seed file", () => {
  it("is fetched from the relative path presets.json, so a sub-path deploy finds it", async () => {
    const fetch = serve({
      "/tools/sky/presets.json": {
        version: 1,
        presets: { dusk: { values: { speed: 2 } } },
      },
    });
    const { presets } = make({ params: { speed: 1 } });
    await presets.ready();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:5173/tools/sky/presets.json",
    );
    expect(presets.list()).toEqual([
      { name: "dusk", source: "file", partial: false },
    ]);
    expect(presets.remove("dusk")).toBe(false);
  });

  it("says nothing when the file is missing", async () => {
    noFile();
    const error = vi.spyOn(console, "error");
    const warn = vi.spyOn(console, "warn");
    const { presets } = make({ params: { speed: 1 } });
    await presets.ready();
    expect(presets.list()).toEqual([]);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(toastText()).toBeUndefined();
  });

  it("is shadowed by a saved preset of the same name, which wins over a code recipe too", async () => {
    serve({
      "/tools/sky/presets.json": {
        presets: { dusk: { values: { speed: 2 } } },
      },
    });
    const id = uid();
    localStorage.setItem(
      `tweakpane-plus:${id}:presets`,
      JSON.stringify({
        version: 1,
        presets: { dusk: { values: { speed: 9 }, savedAt: 1 } },
      }),
    );
    const { presets, params } = make({
      id,
      params: { speed: 1 },
      presets: { dusk: { speed: 4 } },
    });
    await presets.ready();
    expect(presets.list()).toEqual([
      { name: "dusk", source: "saved", partial: false },
    ]);
    presets.apply("dusk");
    expect(params.speed).toBe(9);
  });
});

describe("export", () => {
  it("writes the merged library — seed and saved presets — so re-committing it never drops a seed", async () => {
    serve({
      "/tools/sky/presets.json": {
        presets: { dusk: { values: { speed: 2 } } },
      },
    });
    const { presets, set } = make({
      params: { speed: 1 },
      presets: { calm: { speed: 0.1 } },
    });
    await presets.ready();
    set({ speed: 7 });
    presets.save("mine");
    const bundle = presets.export({ download: false });
    expect(bundle).toEqual({
      format: "tweakpane-plus/presets",
      version: 1,
      presets: {
        dusk: { values: { speed: 2 } },
        mine: { values: { speed: 7 } },
      },
    });
  });

  it("round-trips: an exported bundle served as the seed file gives the same presets", async () => {
    noFile();
    const first = make({ params: { speed: 1 } });
    first.set({ speed: 3 });
    first.presets.save("a");
    const bundle = first.presets.export({ download: false });
    serve({ "/tools/sky/presets.json": bundle });
    const second = make({ params: { speed: 1 } });
    await second.presets.ready();
    second.presets.apply("a");
    expect(second.params.speed).toBe(3);
  });
});

describe("drag and drop", () => {
  it("applies a dropped single preset as one undo entry", async () => {
    noFile();
    const { params, undo, set } = make({ params: { a: 1, b: 1 } });
    set({ a: 2 });
    dropFile(
      "look.json",
      JSON.stringify({ name: "Look", values: { a: 5, b: 6 } }),
    );
    await settle();
    expect(params).toEqual({ a: 5, b: 6 });
    expect(toastText()).toBe("Dropped “Look”");
    undo();
    expect(params).toEqual({ a: 2, b: 1 });
  });

  it("doesn't report keys kept out of presets on purpose as dropped", async () => {
    const { params } = make({
      params: { a: 1, fps: 60 },
      keys: { fps: { presets: false } },
    });
    dropFile(
      "look.json",
      JSON.stringify({ name: "Look", values: { a: 5, fps: 1 } }),
    );
    await settle();
    expect(params).toEqual({ a: 5, fps: 60 });
    expect(toastText()).toBe("Dropped “Look”");
  });

  it("applies a dropped bare params object", async () => {
    noFile();
    const { params } = make({ params: { a: 1 } });
    dropFile("params.json", JSON.stringify({ a: 8 }));
    await settle();
    expect(params.a).toBe(8);
  });

  it("imports a dropped bundle into the library", async () => {
    noFile();
    const { presets } = make({ params: { a: 1 } });
    dropFile(
      "bundle.json",
      JSON.stringify({
        presets: { x: { values: { a: 2 } }, y: { values: { a: 3 } } },
      }),
    );
    await settle();
    expect(presets.list().map((p) => p.name)).toEqual(["x", "y"]);
    expect(toastText()).toBe("Imported 2 presets from bundle.json");
  });

  it("refuses a JSON file that names none of the tool's params", async () => {
    noFile();
    const { params, set } = make({ params: { a: 1, b: 2 } });
    set({ a: 5 });
    dropFile("package.json", JSON.stringify({ name: "x", version: "1.0.0" }));
    await settle();
    expect(params).toEqual({ a: 5, b: 2 });
    expect(toastText()).toBe("Couldn't read package.json: not a preset");
  });

  it("toasts instead of throwing on invalid JSON", async () => {
    noFile();
    make({ params: { a: 1 } });
    dropFile("broken.json", "{nope");
    await settle();
    expect(toastText()).toBe("Couldn't read broken.json: not valid JSON");
  });
});

describe("boot precedence", () => {
  it("a restored session wins", async () => {
    noFile();
    const id = uid();
    const first = make({ id, params: { a: 1 } });
    first.set({ a: 4 });
    first.presets.save("Five");
    first.set({ a: 6 });
    first.dispose();
    const second = make({ id, params: { a: 1 } });
    await second.presets.ready();
    expect(second.params.a).toBe(6);
  });

  it("otherwise the last-selected preset is applied", async () => {
    noFile();
    const id = uid();
    const first = make({ id, params: { a: 1 } });
    first.set({ a: 2 });
    first.presets.save("Two");
    first.set({ a: 3 });
    first.presets.save("Three");
    first.presets.apply("Two");
    first.dispose();
    localStorage.removeItem(`tweakpane-plus:${id}:session`); // a fresh browser profile, say
    const second = make({ id, params: { a: 1 } });
    await second.presets.ready();
    expect(second.params.a).toBe(2);
    expect(second.presets.selected).toBe("Two");
  });

  it("otherwise the most recent preset, waiting for the seed file", async () => {
    serve({
      "/tools/sky/presets.json": {
        presets: { first: { values: { a: 7 } }, last: { values: { a: 8 } } },
      },
    });
    const effect = vi.fn();
    const { params, presets, undo } = make({
      params: { a: 1 },
      keys: { a: { effect } },
    });
    expect(params.a).toBe(1);
    await presets.ready();
    expect(params.a).toBe(8);
    expect(effect).toHaveBeenCalledTimes(1);
    expect(undo()).toBe(false);
  });

  it("waits for the seed file before booting into a full code recipe", async () => {
    serve({
      "/tools/sky/presets.json": { presets: { dusk: { values: { a: 8 } } } },
    });
    const { params, presets } = make({
      params: { a: 1 },
      presets: { base: { values: { a: 3 }, partial: false } },
    });
    expect(params.a).toBe(1);
    await presets.ready();
    expect(params.a).toBe(8);
    expect(presets.selected).toBe("dusk");
  });

  it("never boots into a partial code recipe", async () => {
    noFile();
    const { params, presets } = make({
      params: { a: 1 },
      presets: { tweak: { a: 9 } },
    });
    await presets.ready();
    expect(params.a).toBe(1);
  });

  it("does not override edits made before the seed file arrived", async () => {
    let release!: () => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = () =>
              resolve(
                new Response(
                  JSON.stringify({ presets: { p: { values: { a: 5 } } } }),
                ),
              );
          }),
      ),
    );
    const { params, presets, set } = make({ params: { a: 1 } });
    set({ a: 3 });
    release();
    await presets.ready();
    expect(params.a).toBe(3);
  });
});
