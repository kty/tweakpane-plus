/**
 * The kit's CSS, injected from JS so a consumer never imports a stylesheet.
 * Built from Tweakpane's own custom properties, so it follows the pane theme.
 *
 * Stable, overridable class names:
 * - `.tpp-row`        a row that carries a ↺ button
 * - `.tpp-reset`      the ↺ button (invisible until the row is hovered)
 * - `.tpp-toast`      the toast; `.tpp-toast-on` while it is showing
 */
const STYLE_ID = "tweakpane-plus-styles";

const CSS = `
.tpp-row { position: relative; }
.tpp-reset {
  position: absolute;
  top: 50%;
  right: calc(var(--tp-blade-value-width, 160px) + var(--tp-blade-horizontal-padding, 4px));
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: var(--tp-blade-border-radius, 2px);
  background: none;
  color: var(--tp-label-foreground-color, rgba(187, 188, 196, 0.7));
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.1s, background-color 0.1s;
}
.tpp-row:hover > .tpp-reset,
.tpp-reset:focus-visible { opacity: 0.6; }
.tpp-reset:hover { opacity: 1; background: var(--tp-button-background-color-hover, rgba(187, 188, 196, 0.15)); }
.tpp-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translate(-50%, 8px);
  max-width: min(420px, calc(100vw - 32px));
  padding: 6px 12px;
  border-radius: var(--tp-base-border-radius, 6px);
  background: var(--tp-base-background-color, hsl(230, 7%, 17%));
  color: var(--tp-label-foreground-color, hsl(230, 7%, 75%));
  box-shadow: 0 2px 8px var(--tp-base-shadow-color, rgba(0, 0, 0, 0.2));
  font-family: var(--tp-base-font-family, Roboto Mono, Source Code Pro, Menlo, Courier, monospace);
  font-size: 11px;
  line-height: 1.5;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s, transform 0.15s;
  z-index: 2147483647;
}
.tpp-toast.tpp-toast-on { opacity: 1; transform: translate(-50%, 0); }
@media (prefers-reduced-motion: reduce) { .tpp-toast, .tpp-reset { transition: none; } }
`;

const users = new WeakMap<Document, number>();

/** Injects the stylesheet once per document; the returned function releases this user's claim. */
export function useStyles(doc: Document = document): () => void {
  const count = users.get(doc) ?? 0;
  if (count === 0 && !doc.getElementById(STYLE_ID)) {
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    doc.head.appendChild(style);
  }
  users.set(doc, count + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (users.get(doc) ?? 1) - 1;
    users.set(doc, left);
    if (left === 0) doc.getElementById(STYLE_ID)?.remove();
  };
}
