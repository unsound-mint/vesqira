import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Figure } from "../api/boards";
import type { Run } from "../api/runs";
import { InsertMenu } from "./InsertMenu";

const figure = (revision: string, title: string, source = "cube.fits") => ({ revision, title, provenance: { source: { name: source } } }) as unknown as Figure;
const run = (id: number, name: string, kind = "vgt") => ({ id, name, kind }) as unknown as Run;

const figures = [figure("rev-1", "H I peak"), figure("rev-2", "Gradient map", "lmc.fits")];
const runs = [run(7, "vgt_lmc"), run(8, "rohsa_n3", "rohsa")];

// the triggers are disabled placeholders until the lazy picker has loaded; the first test pays for importing React Aria, which
// takes longer than waitFor's default second when the machine is busy
async function open(user: ReturnType<typeof userEvent.setup>, name: "Figure" | "Run") {
  await waitFor(() => expect(screen.getByRole("button", { name })).toBeEnabled(), { timeout: 8000 });
  await user.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu", { name });
}

describe("inserting into a report", () => {
  it("filters the figures as you type and inserts the chosen one", async () => {
    const user = userEvent.setup();
    const onInsert = vi.fn();
    render(<InsertMenu figures={figures} runs={runs} onInsert={onInsert} />);
    const menu = await open(user, "Figure");
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(2);
    await user.keyboard("grad");
    await waitFor(() => expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(1));
    await user.click(screen.getByRole("menuitem", { name: /Gradient map/ }));
    expect(onInsert).toHaveBeenCalledExactlyOnceWith("![[figure:rev-2]]");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("matches the detail too, and inserts a run with the arrow keys and Enter", async () => {
    const user = userEvent.setup();
    const onInsert = vi.fn();
    render(<InsertMenu figures={figures} runs={runs} onInsert={onInsert} />);
    await open(user, "Run");
    await user.keyboard("rohsa");
    await waitFor(() => expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(1));
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onInsert).toHaveBeenCalledExactlyOnceWith("[[run:8]]");
  });

  it("closes on Escape and puts focus back on the trigger", async () => {
    const user = userEvent.setup();
    render(<InsertMenu figures={figures} runs={runs} onInsert={() => {}} />);
    await open(user, "Run");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Run" })).toHaveFocus());
  });

  it("closes on Escape even with a query typed, and reopens with an empty field", async () => {
    const user = userEvent.setup();
    render(<InsertMenu figures={figures} runs={runs} onInsert={() => {}} />);
    await open(user, "Figure");
    await user.keyboard("zzz");
    expect(await screen.findByText("Nothing matches.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Figure" })).toHaveFocus());
    await open(user, "Figure");
    expect(screen.getByRole("searchbox", { name: "Search figures" })).toHaveValue("");
    expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(2);
  });

  it("says what to do when there is nothing to insert", async () => {
    const user = userEvent.setup();
    render(<InsertMenu figures={[]} runs={[]} onInsert={() => {}} />);
    await open(user, "Figure");
    expect(await screen.findByText("No pinned figures yet. Save one from the viewer.")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await open(user, "Run");
    expect(await screen.findByText("No runs yet. Import one in the explorer.")).toBeInTheDocument();
  });

  it("shows at most 50 rows and finds the rest by typing", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 80 }, (_, i) => run(i + 1, `run_${String(i + 1).padStart(2, "0")}`));
    render(<InsertMenu figures={[]} runs={many} onInsert={() => {}} />);
    const menu = await open(user, "Run");
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(50);
    await user.keyboard("run_80");
    await waitFor(() => expect(within(screen.getByRole("menu")).getAllByRole("menuitem")).toHaveLength(1));
  });
});
