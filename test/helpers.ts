/**
 * Test helpers that act like a person at the pane.
 *
 * Where a control can be reached through its DOM (text fields, checkboxes,
 * selects, the component fields of colours and points), the helpers type into
 * it and dispatch the same events a browser would. Pointer-driven controls
 * (slider tracks, colour pads) cannot be reached that way in happy-dom, so
 * `drag` pushes values through Tweakpane's own value model instead, with the
 * `last` flag a real gesture produces: `false` while moving, `true` on release.
 */
import type { BindingApi } from "@tweakpane/core";

function textInputs(binding: BindingApi): HTMLInputElement[] {
  return [
    ...binding.element.querySelectorAll<HTMLInputElement>("input.tp-txtv_i"),
  ];
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

/** One deliberate edit by a person, ending with `last: true` as a real one does. */
export function humanEdit(binding: BindingApi, value: unknown): void {
  const el = binding.element;
  const checkbox = el.querySelector<HTMLInputElement>("input[type=checkbox]");
  if (checkbox && typeof value === "boolean") {
    if (checkbox.checked !== value) checkbox.click();
    return;
  }
  const select = el.querySelector<HTMLSelectElement>("select");
  if (select && (value === null || typeof value !== "object")) {
    const option = [...select.options].find(
      (o) => o.value === String(value) || o.textContent === String(value),
    );
    if (!option) throw new Error(`humanEdit: no option ${String(value)}`);
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  if (value !== null && typeof value === "object") {
    // Colours and points: one text field per component, after an optional whole-value field.
    const entries = Object.entries(value as Record<string, unknown>);
    const inputs = textInputs(binding);
    const fields = inputs.slice(inputs.length - entries.length);
    entries.forEach(([, v], i) => type(fields[i]!, String(v)));
    return;
  }
  const inputs = textInputs(binding);
  if (inputs.length === 1) {
    type(inputs[0]!, String(value));
    return;
  }
  drag(binding, [value]);
}

/** A pointer gesture: every value but the last arrives with `last: false`. */
export function drag(binding: BindingApi, values: unknown[]): void {
  const model = (
    binding.controller as unknown as {
      value: { setRawValue(v: unknown, o: object): void };
    }
  ).value;
  values.forEach((v, i) => {
    const last = i === values.length - 1;
    model.setRawValue(v, { forceEmit: last, last });
  });
}

/** What a binding's widget currently shows: a number for numeric fields. */
export function shown(
  binding: BindingApi,
): string | number | boolean | undefined {
  const checkbox = binding.element.querySelector<HTMLInputElement>(
    "input[type=checkbox]",
  );
  if (checkbox) return checkbox.checked;
  const select = binding.element.querySelector<HTMLSelectElement>("select");
  if (select) return select.selectedOptions[0]?.textContent ?? undefined;
  const text = textInputs(binding)[0]?.value;
  if (text === undefined || text.trim() === "") return text;
  const n = Number(text);
  return Number.isNaN(n) ? text : n;
}

let counter = 0;
/** A fresh id per test, so the duplicate-id guard never trips between tests. */
export function uid(prefix = "test"): string {
  return `${prefix}-${++counter}-${Math.random().toString(36).slice(2, 7)}`;
}

/** A fresh container in the document. */
export function container(): HTMLElement {
  const el = document.createElement("div");
  document.body.appendChild(el);
  return el;
}

/** Lets queued microtasks and timers of zero delay run. */
export async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
