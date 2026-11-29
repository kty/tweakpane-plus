// src/features/styles.ts
var STYLE_ID = "tweakpane-plus-styles";
var CSS = `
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
var users = /* @__PURE__ */ new WeakMap();
function useStyles(doc = document) {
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

// src/features/toast.ts
var THEME_VARS = [
  "--tp-base-background-color",
  "--tp-base-border-radius",
  "--tp-base-font-family",
  "--tp-base-shadow-color",
  "--tp-label-foreground-color"
];
function createToast(themeSource, options = {}) {
  const duration = options.duration ?? 1800;
  const categories = options.categories ?? {};
  const doc = themeSource()?.ownerDocument ?? document;
  const releaseStyles = useStyles(doc);
  let el = null;
  let timer;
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
    }
  };
}

export {
  useStyles,
  createToast
};
//# sourceMappingURL=chunk-HZKOKXEI.js.map