import { railItem } from "./rail";
import type { Mode, RailItem } from "./rail";

const base = { runFrom: "viewer" as Mode, noProjectYet: false, terminalOpen: false };

describe("railItem", () => {
  it("names one rail button for every surface", () => {
    const expected: Record<Mode, RailItem> = {
      viewer: "explorer", look: "explorer", needs: "explorer", import: "explorer", health: "explorer",
      boards: "boards", runs: "runs", family: "family", jobs: "jobs", reports: "reports", open: "open",
      run: "explorer", rerun: "explorer",
    };
    for (const [mode, item] of Object.entries(expected) as [Mode, RailItem][]) expect(railItem(mode, base), mode).toBe(item);
  });

  it("keeps a run page under the surface it was opened from", () => {
    expect(railItem("run", { ...base, runFrom: "runs" })).toBe("runs");
    expect(railItem("rerun", { ...base, runFrom: "jobs" })).toBe("jobs");
    expect(railItem("run", { ...base, runFrom: "viewer" })).toBe("explorer");
  });

  it("calls the first-run page the Open project page, and lets a terminal cover everything", () => {
    expect(railItem("viewer", { ...base, noProjectYet: true })).toBe("open");
    expect(railItem("boards", { ...base, terminalOpen: true })).toBe("terminal");
  });
});
