import type { Kit } from "../core/kit.js";
import type { Diff, ParamKey, Params } from "../core/types.js";

export interface UndoOptions {
  /** How many entries to keep. Default 200. */
  limit?: number;
}

interface Entry<P> {
  label: string;
  diff: Diff<P>;
}

export interface UndoHistory {
  undo(): boolean;
  redo(): boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/**
 * Undo history built from the pipeline's commits: one entry per commit, as a
 * deep-cloned diff plus its label. Undoing applies the `from` side back
 * through the pipeline, so effects re-run and the scene matches the values.
 * History lives in memory only.
 */
export function installUndo<P extends Params>(
  kit: Kit<P>,
  options: UndoOptions = {},
): UndoHistory {
  const limit = Math.max(1, options.limit ?? 200);
  const past: Entry<P>[] = [];
  const future: Entry<P>[] = [];

  kit.onCommit((commit) => {
    if (
      commit.source === "undo" ||
      commit.source === "redo" ||
      commit.source === "restore"
    )
      return;
    const diff: Diff<P> = {};
    let any = false;
    for (const key of Object.keys(commit.diff) as ParamKey<P>[]) {
      if (kit.settings(key).undo === false) continue;
      diff[key] = commit.diff[key];
      any = true;
    }
    if (!any) return;
    past.push({ label: commit.label, diff });
    if (past.length > limit) past.splice(0, past.length - limit);
    future.length = 0;
  });

  function step(
    from: Entry<P>[],
    to: Entry<P>[],
    side: "from" | "to",
    source: "undo" | "redo",
  ): boolean {
    const entry = from.pop();
    if (!entry) return false;
    const patch: Partial<P> = {};
    for (const key of Object.keys(entry.diff) as ParamKey<P>[]) {
      patch[key] = entry.diff[key]![side] as P[ParamKey<P>];
    }
    kit.apply(patch, { label: entry.label, source });
    to.push(entry);
    kit.notify(
      `${source === "undo" ? "Undo" : "Redo"}: ${entry.label}`,
      "undo",
    );
    return true;
  }

  return {
    undo: () => step(past, future, "from", "undo"),
    redo: () => step(future, past, "to", "redo"),
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
  };
}
