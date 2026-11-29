import type {
  BindingApi,
  BladeApi,
  FolderApi,
  TabApi,
  TabPageApi,
} from "@tweakpane/core";
import type { Pane } from "tweakpane";

/**
 * Helpers for `attach()`, which meets a pane that already has controls.
 *
 * This is the only place the kit reads Tweakpane internals: a binding's target
 * object lives at `controller.value.binding.target` (private `obj_`), verified
 * in @tweakpane/core 2.0.5. Re-verify on a major upgrade.
 */

type Node = BladeApi & {
  key?: string;
  children?: BladeApi[];
  pages?: TabPageApi[];
};

export interface FoundBinding {
  binding: BindingApi;
  object: unknown;
  key: string;
  readonly: boolean;
}

export function isBinding(api: unknown): boolean {
  return (
    typeof api === "object" &&
    api !== null &&
    "key" in api &&
    "refresh" in api &&
    "controller" in api
  );
}

function bindingTarget(binding: BindingApi): {
  object: unknown;
  readonly: boolean;
} {
  const value = (
    binding.controller as unknown as {
      value?: { binding?: Record<string, unknown> };
    }
  ).value;
  const b = value?.binding;
  const target = b?.["target"] as { obj_?: unknown } | undefined;
  // Monitors read through a ticker and have no writer.
  const readonly = !b || typeof b["write"] !== "function";
  return { object: target?.obj_, readonly };
}

/** Every container (pane, folders, tab pages) and every binding under `root`. */
export function walk(root: Pane | FolderApi | TabPageApi): {
  containers: Array<Pane | FolderApi | TabPageApi>;
  tabs: TabApi[];
  bindings: FoundBinding[];
} {
  const containers: Array<Pane | FolderApi | TabPageApi> = [];
  const tabs: TabApi[] = [];
  const bindings: FoundBinding[] = [];
  const visit = (node: Node) => {
    if (isBinding(node)) {
      const binding = node as BindingApi;
      const { object, readonly } = bindingTarget(binding);
      bindings.push({ binding, object, key: binding.key, readonly });
      return;
    }
    if (Array.isArray(node.pages)) {
      tabs.push(node as unknown as TabApi);
      node.pages.forEach((page) => visit(page as unknown as Node));
      return;
    }
    if (Array.isArray(node.children)) {
      containers.push(node as unknown as Pane);
      node.children.forEach((child) => visit(child as Node));
    }
  };
  visit(root as unknown as Node);
  return { containers, tabs, bindings };
}
