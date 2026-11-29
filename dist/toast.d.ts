import { T as ToastOptions, b as Toast } from './toast-Bg6aIz0M.js';
export { c as ToastCategory } from './toast-Bg6aIz0M.js';
import '@tweakpane/core';
import 'tweakpane';

/**
 * The toast on its own: `const toast = createToast(pane.element)`, then
 * `toast.show("Saved")`. Follows the theme of the element you give it.
 */

declare function createToast(themeSource?: HTMLElement | null, options?: ToastOptions): Toast;

export { Toast, ToastOptions, createToast };
