import type { ButtonApi, FolderApi } from "@tweakpane/core";
import type { Pane } from "tweakpane";
import type { Kit } from "../core/kit.js";
import type { Params } from "../core/types.js";
import type { Session } from "./persist.js";
import type { Store } from "./store.js";

export interface Actions {
  /** Every param back to its code default, one undo entry. A reload stays on the defaults; saving continues. */
  resetAll(): void;
  /** Clears the stored session and stops writing until reload. */
  forgetSession(): void;
  /** Adds the Reset all button to a container. */
  mount(container: Pane | FolderApi): void;
  readonly mounted: boolean;
}

/**
 * Two intentions kept apart: "put everything back to how the code ships"
 * (Reset all, which keeps auto-saving — after it the live values are the
 * defaults, so what gets written back is harmless) and "stop remembering me"
 * (forgetSession, which latches saving off and says so).
 */
export function installActions<P extends Params>(
  kit: Kit<P>,
  session: Session | null,
  store: Store,
  deselectPreset: () => void,
): Actions {
  let mounted = false;
  const actions: Actions = {
    get mounted() {
      return mounted;
    },
    resetAll() {
      kit.apply(kit.defaults(), { label: "Reset all", source: "reset" });
      // An empty stored session (not a missing one) and no remembered preset,
      // so the boot rule doesn't bring a preset back on reload.
      session?.clear();
      deselectPreset();
      kit.notify("Reset all", "reset");
    },
    forgetSession() {
      session?.forget();
      store.remove("selected");
      kit.notify(
        "Session forgotten: changes won't be saved until you reload",
        "storage",
      );
    },
    mount(container) {
      mounted = true;
      const button = container.addButton({ title: "Reset all" }) as ButtonApi;
      button.on("click", () => actions.resetAll());
    },
  };
  return actions;
}
