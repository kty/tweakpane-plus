import type { Kit } from "../core/kit.js";
import type { Params } from "../core/types.js";
import { togglePanel } from "./panel.js";
import type { UndoHistory } from "./undo.js";

/**
 * Keyboard shortcuts. The kit registers undo, redo and hide only, each
 * configurable or `false`, and all of them stand aside while the user types.
 */

/** A combo such as `"mod+z"`, `"mod+shift+z"` or `"h"`. `mod` is ⌘ or Ctrl. */
export type Shortcut = string | string[] | false;

const NOT_TEXT = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "range",
  "color",
  "file",
  "image",
]);

/**
 * Whether a key event is part of typing: focus in a text field, a textarea, a
 * select or contenteditable content. Exported for host key handlers.
 */
export function isTyping(
  target: EventTarget | null | undefined = globalThis.document?.activeElement,
): boolean {
  if (!target || typeof (target as Element).closest !== "function")
    return false;
  const el = target as HTMLElement;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT")
    return !NOT_TEXT.has(
      ((el as HTMLInputElement).type || "text").toLowerCase(),
    );
  if (el.isContentEditable) return true;
  const editable = el.closest("[contenteditable]");
  return !!editable && editable.getAttribute("contenteditable") !== "false";
}

interface Combo {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

function parse(combo: string): Combo {
  const parts = combo
    .toLowerCase()
    .split("+")
    .map((p) => p.trim());
  const key = parts.pop() ?? "";
  return {
    key,
    mod:
      parts.includes("mod") ||
      parts.includes("ctrl") ||
      parts.includes("cmd") ||
      parts.includes("meta"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt") || parts.includes("option"),
  };
}

export function matches(
  event: KeyboardEvent,
  shortcut: Shortcut | undefined,
): boolean {
  if (!shortcut) return false;
  const combos = Array.isArray(shortcut) ? shortcut : [shortcut];
  const key = event.key.toLowerCase();
  const mod = event.metaKey || event.ctrlKey;
  return combos.some((c) => {
    const want = parse(c);
    return (
      want.key === key &&
      want.mod === mod &&
      want.shift === event.shiftKey &&
      want.alt === event.altKey
    );
  });
}

/** Listens for keydown on the window; ignores repeats of handled keys while typing. */
export function onShortcut(
  win: Window,
  handler: (event: KeyboardEvent) => boolean,
): () => void {
  const listener = (event: KeyboardEvent) => {
    if (event.defaultPrevented || isTyping(event.target)) return;
    if (handler(event)) event.preventDefault();
  };
  win.addEventListener("keydown", listener);
  return () => win.removeEventListener("keydown", listener);
}

/** The kit registers these shortcuts only. Each takes a combo, a list of combos, or `false`. */
export interface KeyboardOptions {
  /** Default `"mod+z"` (⌘Z / Ctrl+Z). */
  undo?: Shortcut;
  /** Default `["mod+shift+z", "mod+y"]`. */
  redo?: Shortcut;
  /** Toggles the panel. Default `"h"`. */
  hide?: Shortcut;
  /**
   * `"pane"` (default) toggles Tweakpane's own hidden state; `"class"` toggles
   * `hideClass` on the host container instead, so CSS can animate the panel away.
   */
  hideMode?: "pane" | "class";
  /** The class `hideMode: "class"` toggles. Default `"tpp-hidden"`. */
  hideClass?: string;
}

/** Registers undo, redo and hide on the pane's window. */
export function installKeyboard<P extends Params>(
  kit: Kit<P>,
  history: UndoHistory | null,
  options: KeyboardOptions,
): void {
  const undo = options.undo ?? "mod+z";
  const redo = options.redo ?? ["mod+shift+z", "mod+y"];
  const hide = options.hide ?? "h";
  const win = kit.pane.document.defaultView;
  if (!win) return;
  kit.addDisposer(
    onShortcut(win, (event) => {
      if (history && matches(event, undo)) return (history.undo(), true);
      if (history && matches(event, redo)) return (history.redo(), true);
      if (matches(event, hide)) {
        togglePanel(
          kit,
          options.hideMode ?? "pane",
          options.hideClass ?? "tpp-hidden",
        );
        return true;
      }
      return false;
    }),
  );
}
