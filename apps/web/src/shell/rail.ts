/** Every surface the shell can show in its canvas: the viewer and the pages that replace it. */
export type Mode = "viewer" | "boards" | "jobs" | "reports" | "runs" | "run" | "rerun" | "open" | "look" | "needs" | "health" | "import" | "family";

/** The workbench rail's buttons. Exactly one of them is current at any time. */
export type RailItem = "open" | "explorer" | "boards" | "runs" | "family" | "jobs" | "reports" | "terminal";

/**
 * Which rail button marks where the person is. Explorer is home: the viewer and the pages that grow out of a project
 * (first look, to answer, import, health). A run page belongs to the surface it was opened from, so the results table stays
 * current on a run opened from it. The first-run page (no project yet) is the Open project page though `mode` is still the
 * viewer, and a terminal covers the whole window, so it wins.
 */
export function railItem(mode: Mode, opts: { runFrom: Mode; noProjectYet: boolean; terminalOpen: boolean }): RailItem {
  if (opts.terminalOpen) return "terminal";
  if (mode === "open" || opts.noProjectYet) return "open";
  if (mode === "run" || mode === "rerun") return opts.runFrom === "viewer" ? "explorer" : railItem(opts.runFrom, { ...opts, noProjectYet: false, terminalOpen: false });
  if (mode === "boards" || mode === "runs" || mode === "family" || mode === "jobs" || mode === "reports") return mode;
  return "explorer";
}
