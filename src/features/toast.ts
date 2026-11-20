import type { ToastCategory } from "../core/types.js";
import { useStyles } from "./styles.js";

export interface ToastOptions {
  /** How long a message stays, in ms. Default 1800. */
  duration?: number;
  /** Switch categories off individually, e.g. `{ undo: false }`. */
  categories?: Partial<Record<ToastCategory, boolean>>;
}

/** The custom properties copied from the pane, so a toast outside it still follows its theme. */
const THEME_VARS = [
  "--tp-base-background-color",
  "--tp-base-border-radius",
  "--tp-base-font-family",
  "--tp-base-shadow-color",
  "--tp-label-foreground-color",
];

export interface Toast {
  show(message: string, category?: ToastCategory): void;
  dispose(): void;
}

/**
 * A small transient message, styled from the pane's theme. One element per
 * toast, created on first use and removed on dispose.
 */
export function createToast(
  themeSource: () => HTMLElement | null,
  options: ToastOptions = {},
): Toast {
  const duration = options.duration ?? 1800;
  const categories = options.categories ?? {};
  const doc = themeSource()?.ownerDocument ?? document;
  const releaseStyles = useStyles(doc);
  let el: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    show(message, category = "info") {
      if (categories[category] === false) return;
      if (!el) {
        el = doc.createElement("div");
        el.className = "tpp-toast";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        doc.body.appendChild(el);
      }
      const source = themeSource();
      if (source) {
        const computed = (doc.defaultView ?? window).getComputedStyle(source);
        for (const name of THEME_VARS) {
          const value = computed.getPropertyValue(name);
          if (value) el.style.setProperty(name, value);
        }
      }
      el.textContent = message;
      el.dataset.category = category;
      el.classList.add("tpp-toast-on");
      clearTimeout(timer);
      timer = setTimeout(() => el?.classList.remove("tpp-toast-on"), duration);
    },
    dispose() {
      clearTimeout(timer);
      el?.remove();
      el = null;
      releaseStyles();
    },
  };
}
