import type { BladeApi } from "@tweakpane/core";
import type { Kit } from "../core/kit.js";
import type { Params } from "../core/types.js";

type Prop = "hidden" | "disabled" | "label" | "title";

interface Live<P> {
  api: Record<string, unknown>;
  prop: Prop;
  fn: (params: P) => unknown;
  last: unknown;
}

const BINDING_PROPS: Prop[] = ["hidden", "disabled", "label"];
const FOLDER_PROPS: Prop[] = ["hidden", "disabled", "title"];

/**
 * `hidden` / `disabled` / `label` / `title` as functions of the params.
 *
 * A function is evaluated once to give Tweakpane a plain value (so nothing
 * flashes), then re-evaluated after every change the pipeline applies — a
 * widget edit, `ui.set`, undo, ↺, a preset — and written through the blade's
 * own setter. Plain booleans and strings pass straight through to Tweakpane.
 */
export function installDynamicProps<P extends Params>(kit: Kit<P>): void {
  const live: Live<P>[] = [];

  kit.transformParams((options, kind) => {
    const props = kind === "binding" ? BINDING_PROPS : FOLDER_PROPS;
    const fns = props.filter((prop) => typeof options[prop] === "function");
    if (fns.length === 0) return { options };
    const plain: Record<string, unknown> = { ...options };
    const pending: Array<Omit<Live<P>, "api">> = [];
    for (const prop of fns) {
      const fn = options[prop] as (params: P) => unknown;
      const value = evaluate(fn, kit.params, prop);
      plain[prop] = value;
      pending.push({ prop, fn, last: value });
    }
    return {
      options: plain,
      after(api) {
        const blade = api as unknown as BladeApi;
        const target = api as unknown as Record<string, unknown>;
        const entries = pending.map((p) => ({ ...p, api: target }));
        live.push(...entries);
        const dispose = blade.dispose;
        blade.dispose = () => {
          for (const entry of entries) {
            const i = live.indexOf(entry);
            if (i >= 0) live.splice(i, 1);
          }
          dispose.call(blade);
        };
      },
    };
  });

  kit.onUpdate(() => {
    for (const entry of live) {
      const value = evaluate(entry.fn, kit.params, entry.prop);
      if (Object.is(value, entry.last)) continue;
      entry.last = value;
      entry.api[entry.prop] = value;
    }
  });
}

function evaluate<P>(
  fn: (params: P) => unknown,
  params: P,
  prop: Prop,
): unknown {
  try {
    return fn(params);
  } catch (error) {
    console.error(`[tweakpane-plus] the ${prop} function threw:`, error);
    return prop === "hidden" || prop === "disabled" ? false : "";
  }
}
