import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewPage } from "./ReviewPage";

// What a reviewer sees of two runs on one board: the settings, code and results that differ, before opening anything.
const run = (name: string, dn: string, am: number, over: object = {}) => ({
  name, kind: "vgt", role: "psi", gitCommit: "bcbaed4ec980ffff", dirty: false, reproducibleFromCommit: true, generatedAt: "2026-12-20T00:00:00Z",
  review: { qc: "not_assessed", interpretation: "not_interpreted", note: "" },
  params: [{ key: "dn", value: dn, source: "config" }, { key: "ker", value: "4", source: "config" }],
  metrics: [{ key: "alignment_measure", value: am, unit: "", uncertainty: null, uncertaintyKind: "", n: 100, definition: "mean cos 2θ", status: "declared" }],
  ...over,
});
const item = (n: number, title: string, r: object | null) => ({
  revision: `r${n}`, title, caption: "", note: "", previewSha: String(n).repeat(64), width: 4, height: 3,
  provenance: {
    source: { name: "psi.fits", sizeBytes: 10, modifiedAt: "", identity: "a reference to the file", headerDeclaredByFile: { axes: [], bunit: null, radesys: null, specsys: null, bitpix: null } },
    view: { kind: "orientation", channel: 0 }, tiers: [], statements: [], ...(r ? { run: r } : {}),
  },
});
async function show(...items: object[]) {
  const review = { snapshot: { boardTitle: "Two windows", label: "v1", createdAt: "2026-12-20T00:00:00Z", expiresAt: "2027-01-01T00:00:00Z", items }, comments: [], outcome: { value: "" } };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(review), { headers: { "Content-Type": "application/json" } })));
  render(<ReviewPage token="tok" />);
  await screen.findByRole("heading", { name: "Two windows" });
  return screen.queryByRole("region", { name: "What differs" });
}
const row = (within_: HTMLElement, name: string) => within(within_).getByRole("rowheader", { name }).closest("tr") as HTMLElement;

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("what differs, on the review page", () => {
  it("shows the setting that differs and both results without opening anything, and not the setting that is equal", async () => {
    const region = (await show(item(1, "Window 10", run("dn10", "10", 0.7)), item(2, "Window 20", run("dn20", "20", 0.9))))!;
    expect(within(row(region, "dn")).getAllByRole("cell").map((c) => c.textContent)).toEqual(["10", "20"]);
    expect(within(region).queryByRole("rowheader", { name: "ker" })).toBeNull();
    expect(within(row(region, "alignment_measure")).getAllByRole("cell").map((c) => c.textContent)).toEqual([expect.stringContaining("0.7"), expect.stringContaining("0.9"), "same definition and unit"]);
    expect(within(region).getByText(/did not compute or check these numbers/)).toBeInTheDocument();
    expect(region.closest("details")).toBeNull();
  });

  it("counts a run once when several of its maps are on the board", async () => {
    const a = run("dn10", "10", 0.7);
    const region = (await show(item(1, "psi 10", a), item(2, "reliability 10", { ...a, role: "reliability" }), item(3, "psi 20", run("dn20", "20", 0.9))))!;
    expect(within(row(region, "dn")).getAllByRole("cell").map((c) => c.textContent)).toEqual(["10", "20"]);
  });

  it("says when no setting differs, and still shows that the code does", async () => {
    const region = (await show(item(1, "A", run("a", "10", 0.7)), item(2, "B", run("b", "10", 0.7, { dirty: true, reproducibleFromCommit: false }))))!;
    expect(within(region).getByText("No recorded setting differs.")).toBeInTheDocument();
    expect(within(row(region, "Code")).getByText(/not reproducible from the commit/)).toBeInTheDocument();
  });

  it("names the columns by figure when both runs have the same name", async () => {
    const region = (await show(item(1, "Window 10", run("vgt", "10", 0.7)), item(2, "Window 20", run("vgt", "20", 0.9))))!;
    expect(within(region).getAllByRole("columnheader", { name: "Window 10" }).length).toBeGreaterThan(0);
  });

  it.each([
    ["one run", [item(1, "A", run("a", "10", 0.7)), item(2, "No run", null)]],
    ["three runs", [item(1, "A", run("a", "10", 0.7)), item(2, "B", run("b", "20", 0.8)), item(3, "C", run("c", "30", 0.9))]],
  ])("shows nothing for %s", async (_name, items) => {
    expect(await show(...items)).toBeNull();
  });
});
