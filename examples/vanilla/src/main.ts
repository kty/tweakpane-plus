import p5 from "p5";
import { createPane } from "@kty/tweakpane-plus";

/**
 * A starfield. Everything the art director tunes lives in `params`;
 * readouts (fps) live elsewhere, because everything in params is persisted,
 * preset-able and undoable.
 */
const defaults = {
  seed: 1,
  starCount: 400,
  speed: 1,
  size: 2,
  tint: { r: 230, g: 220, b: 255 },
  origin: { x: 0.5, y: 0.5 },
  shape: "circle",
  trails: false,
  fade: 40,
};
type Params = typeof defaults;

let stars: Array<{ x: number; y: number; z: number }> = [];
let rebuilds = 0;
const stats = { fps: 0, rebuilds: 0 };

function rebuild(params: Params) {
  rebuilds++;
  let s = params.seed * 9301 + 49297;
  const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  stars = Array.from({ length: params.starCount }, () => ({
    x: rand() * 2 - 1,
    y: rand() * 2 - 1,
    z: rand(),
  }));
}

const { pane, params, ui } = createPane({
  id: "example-vanilla-stars",
  title: "Stars",
  container: document.getElementById("pane")!,
  params: structuredClone(defaults),
  keys: {
    seed: { effect: rebuild },
    starCount: { effect: rebuild, on: "last" },
  },
  hot: import.meta.hot,
});

const field = pane.addFolder({ title: (p) => `Field · ${p.starCount} stars` });
field.addBinding(params, "starCount", { min: 10, max: 2000, step: 10 });
field.addBinding(params, "seed", { min: 1, max: 100, step: 1 });
field.addBinding(params, "speed", { min: 0, max: 5 });
const look = pane.addFolder({ title: "Look" });
look.addBinding(params, "size", { min: 0.5, max: 8 });
look.addBinding(params, "tint");
look.addBinding(params, "shape", {
  options: { circle: "circle", square: "square" },
});
look.addBinding(params, "trails");
// Only matters with trails on: hides itself otherwise, after undo and presets too.
look.addBinding(params, "fade", { min: 5, max: 120, hidden: (p) => !p.trails });
look.addBinding(params, "origin", {
  x: { min: 0, max: 1 },
  y: { min: 0, max: 1 },
});
const readouts = pane.addFolder({ title: "Readouts" });
readouts.addBinding(stats, "fps", { readonly: true });
readouts.addBinding(stats, "rebuilds", { readonly: true });

rebuild(params);

window.addEventListener("keydown", (e) => {
  if (e.key === "r" && !(e.target instanceof HTMLInputElement)) {
    ui.set({ seed: 1 + Math.floor(Math.random() * 100) }, { label: "Reseed" });
  }
});

new p5((p: p5) => {
  let dragging: { end(): void } | null = null;
  p.setup = () => {
    p.createCanvas(window.innerWidth, window.innerHeight).parent("sketch");
  };
  p.windowResized = () => p.resizeCanvas(window.innerWidth, window.innerHeight);
  p.mousePressed = (e?: MouseEvent) => {
    if (e && (e.target as HTMLElement).tagName !== "CANVAS") return;
    // A canvas drag is one undoable move: open a transaction, close it on release.
    dragging = ui.transaction("Move origin");
  };
  p.mouseDragged = () => {
    if (dragging)
      ui.set({ origin: { x: p.mouseX / p.width, y: p.mouseY / p.height } });
  };
  p.mouseReleased = () => {
    dragging?.end();
    dragging = null;
  };
  p.draw = () => {
    p.background(13, 13, 16, params.trails ? params.fade : 255);
    const ox = params.origin.x * p.width;
    const oy = params.origin.y * p.height;
    p.noStroke();
    p.fill(params.tint.r, params.tint.g, params.tint.b);
    for (const s of stars) {
      s.z -= 0.002 * params.speed;
      if (s.z <= 0.01) s.z += 1;
      const x = ox + (s.x / s.z) * p.width * 0.25;
      const y = oy + (s.y / s.z) * p.height * 0.25;
      const d = params.size * (1 - s.z) * 2;
      if (params.shape === "circle") p.circle(x, y, d);
      else p.square(x - d / 2, y - d / 2, d);
    }
    stats.fps = Math.round(p.frameRate());
    stats.rebuilds = rebuilds;
  };
}, document.getElementById("sketch")!);
