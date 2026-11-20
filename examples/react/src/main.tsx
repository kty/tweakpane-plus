import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { usePane, useParam, type PaneHandle } from "@kty/tweakpane-plus/react";

const defaults = {
  count: 24,
  speed: 1,
  radius: 120,
  color: { r: 120, g: 180, b: 255 },
  label: "orbit",
};
type Params = typeof defaults;

function rebuildRing(params: Params) {
  console.info(`[example] rebuilt ring with ${params.count} dots`);
}

/** Draws every frame from params directly: no React re-render per frame or per tweak. */
function Canvas({ tool }: { tool: PaneHandle<Params> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    let frame = 0;
    let t = 0;
    const draw = () => {
      const p = tool.params;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      ctx.fillStyle = "#101014";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = `rgb(${p.color.r}, ${p.color.g}, ${p.color.b})`;
      t += 0.01 * p.speed;
      for (let i = 0; i < p.count; i++) {
        const a = t + (i / p.count) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(
          canvas.width / 2 + Math.cos(a) * p.radius,
          canvas.height / 2 + Math.sin(a) * p.radius,
          4,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [tool]);
  return <canvas ref={ref} />;
}

/** Shows values in JSX: re-renders only when these params change. */
function Hud({ tool }: { tool: PaneHandle<Params> }) {
  const label = tool.useParam("label");
  const count = useParam(tool, "count");
  return (
    <div className="hud">
      {label} · {count} dots
    </div>
  );
}

function App() {
  const paneHost = useRef<HTMLDivElement>(null);
  const tool = usePane(
    defaults,
    ({ pane, params }) => {
      pane.addBinding(params, "label");
      pane.addBinding(params, "count", { min: 3, max: 200, step: 1 });
      pane.addBinding(params, "speed", { min: 0, max: 5 });
      pane.addBinding(params, "radius", { min: 20, max: 400 });
      pane.addBinding(params, "color");
    },
    {
      id: "example-react-orbit",
      title: "Orbit",
      container: paneHost,
      keys: { count: { effect: rebuildRing, on: "last" } },
    },
  );
  return (
    <>
      <Canvas tool={tool} />
      <Hud tool={tool} />
      <div className="pane" ref={paneHost} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
