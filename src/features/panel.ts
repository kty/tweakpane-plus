import type { FolderApi } from "@tweakpane/core";
import type { Kit } from "../core/kit.js";
import { walk } from "../core/walk.js";
import type { Params } from "../core/types.js";

/** Default media query under which every folder starts collapsed. */
export const SMALL_SCREEN = "(max-width: 640px)";

/**
 * On a small screen every folder starts collapsed, so the panel opens as a
 * short scannable list. Applied before Tweakpane builds the folder, and to
 * the folders a pane passed to `attach` already has.
 */
export function installMobileCollapse<P extends Params>(
  kit: Kit<P>,
  query: string,
): void {
  const win = kit.pane.document.defaultView;
  const small = () => {
    try {
      return !!win?.matchMedia?.(query).matches;
    } catch {
      return false;
    }
  };
  if (small()) {
    for (const c of walk(kit.pane).containers)
      if (c !== kit.pane && "expanded" in c) (c as FolderApi).expanded = false;
  }
  kit.transformParams((options, kind) => {
    if (kind !== "folder" || !small()) return { options };
    return { options: { ...options, expanded: false } };
  });
}

/** Toggles the panel: Tweakpane's own hidden state, or a class on the host container. */
export function togglePanel<P extends Params>(
  kit: Kit<P>,
  mode: "pane" | "class",
  className: string,
): void {
  if (mode === "pane") {
    kit.pane.hidden = !kit.pane.hidden;
    return;
  }
  kit.pane.element.parentElement?.classList.toggle(className);
}
