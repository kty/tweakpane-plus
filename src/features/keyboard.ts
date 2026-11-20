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
