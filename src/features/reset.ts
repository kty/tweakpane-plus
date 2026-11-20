import type { Kit } from "../core/kit.js";
import type { Params, ParamKey } from "../core/types.js";
import { useStyles } from "./styles.js";

/**
 * Adds a ↺ button to every tracked row. A click returns that one param to its
 * captured code default through the pipeline, so its effect runs and it lands
 * as one undo entry. Rows without Tweakpane's value column (some third-party
 * controls) are skipped silently; `debug` logs them.
 */
export function installResetButtons<P extends Params>(kit: Kit<P>): void {
  const releaseStyles = useStyles(kit.pane.document);
  const buttons: Array<{ row: HTMLElement; button: HTMLButtonElement }> = [];

  kit.onBinding((binding, key, options) => {
    const row = binding.element;
    if (!row.querySelector(".tp-lblv_v")) {
      if (kit.debug)
        console.info(
          `[tweakpane-plus] no ↺ for "${key}": the control has no value column`,
        );
      return;
    }
    const label = typeof options.label === "string" ? options.label : key;
    const button = row.ownerDocument.createElement("button");
    button.type = "button";
    button.className = "tpp-reset";
    button.textContent = "↺";
    button.title = `Reset ${label}`;
    button.setAttribute("aria-label", `Reset ${label} to its default`);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      resetKey(kit, key, `Reset ${label}`);
    });
    row.classList.add("tpp-row");
    row.appendChild(button);
    buttons.push({ row, button });
  });

  kit.addDisposer(() => {
    for (const { row, button } of buttons) {
      button.remove();
      row.classList.remove("tpp-row");
    }
    releaseStyles();
  });
}

export function resetKey<P extends Params>(
  kit: Kit<P>,
  key: ParamKey<P>,
  label: string,
): void {
  kit.apply({ [key]: kit.defaults(key) } as unknown as Partial<P>, {
    label,
    source: "reset",
  });
}
