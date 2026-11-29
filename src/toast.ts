/**
 * The toast on its own: `const toast = createToast(pane.element)`, then
 * `toast.show("Saved")`. Follows the theme of the element you give it.
 */
import {
  createToast as create,
  type Toast,
  type ToastOptions,
} from "./features/toast.js";

export type { Toast, ToastOptions };
export type { ToastCategory } from "./core/types.js";

export function createToast(
  themeSource?: HTMLElement | null,
  options?: ToastOptions,
): Toast {
  return create(() => themeSource ?? null, options);
}
