import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardsView } from "./BoardsView";
import { forgetBoardStacks } from "../undo/boardCommands";

vi.mock("../viewer/useViewer", () => ({ useViewer: () => ({ plane: null, interp: null, reliability: null }) }));
vi.mock("../viewer/PlaneViewer", () => ({ PlaneViewer: () => <div /> }));

// The board screen's header: one calm row, one loud action, the rare commands in the overflow menu (ADR 0075).
const fig = (id: number) => ({
  id, datasetId: 1, title: `Figure ${id}`, caption: "", createdAt: "", revision: `r${id}`.padEnd(12, "0"), width: 10, height: 10,
  provenance: { source: { name: "cube", identity: "i" }, view: { kind: "plane", channel: 0 }, statements: [] },
});
const board = (figures: number) => ({ id: 1, title: "LMC weekly", createdAt: "", updatedAt: "2026-11-27T14:02:00Z", items: Array.from({ length: figures }, (_, i) => ({ position: i, kind: "figure", figure: fig(i + 1), note: "" })) });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

let figures = 2;
let posts: { url: string; body: unknown }[] = [];
beforeEach(() => {
  forgetBoardStacks();
  figures = 2;
  posts = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") { posts.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined }); return json(url === "/api/boards" ? { ...board(0), id: 2, title: "Second" } : {}); }
    if (url === "/api/boards/1/impact") return json({ kind: "board", id: 1, name: "LMC weekly", archived: false, blocked: false, blockers: [], digest: "d1", fileNote: "No file is deleted.", ownedBytes: null, groups: [] });
    if (url.endsWith("/snapshots")) return json({ snapshots: [] });
    if (url.startsWith("/api/boards/1")) return json(board(figures));
    if (url.startsWith("/api/boards")) return json({ boards: [board(figures)] });
    return json({});
  }));
});
afterEach(() => vi.unstubAllGlobals());

async function openMenu() {
  await waitFor(() => expect(screen.getByRole("button", { name: "More board actions" })).toBeEnabled()); // the menu loads on demand
  await userEvent.click(screen.getByRole("button", { name: "More board actions" }));
  return screen.findByRole("menu");
}

describe("the board header", () => {
  it("shows the picker as the title, icon-only undo and redo, Present and one primary action", async () => {
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    expect(screen.getByLabelText("Board", { selector: "select" })).toHaveValue("1");
    const undo = screen.getByRole("group", { name: "Undo and redo for the board" });
    expect(within(undo).getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(within(undo).getByRole("button", { name: "Redo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Present" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Share for review" }).className).toMatch(/primary/);
  });

  it("keeps the rare commands in the overflow menu, and the destructive one last", async () => {
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    for (const name of ["Prepare for offline…", "Print or save as PDF", "Arrange automatically", "Archive", "Delete…"]) expect(screen.queryByRole("button", { name })).toBeNull();
    const menu = await openMenu();
    const items = [...menu.querySelectorAll('[role^="menuitem"]')].map((i) => i.textContent); // in the order shown
    expect(items).toEqual(["New board…", "Prepare for offline…", "Print or save as PDF", "Arrange automatically", "Show archived boards", "Archive", "Delete…"]);
    const print = screen.getByRole("menuitem", { name: "Print or save as PDF" });
    expect(print).toHaveAttribute("href", "#/print/1");
    expect(print).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("menuitemcheckbox", { name: "Show archived boards" })).toHaveAttribute("aria-checked", "false");
  });

  it("states the figure count and the last edit, and that nothing is shared once the shared list has been read", async () => {
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    const shared = await screen.findByText("Not shared yet");
    expect(shared.parentElement).toHaveTextContent(/2 figures/);
    expect(shared.parentElement).toHaveTextContent(/Edited /);
  });

  it("opens a new-board field from the menu and creates the board", async () => {
    const user = userEvent.setup();
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    expect(screen.queryByLabelText("New board")).toBeNull();
    await openMenu();
    await user.click(screen.getByRole("menuitem", { name: "New board…" }));
    const field = await screen.findByLabelText("New board");
    await waitFor(() => expect(field).toHaveFocus());
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    await user.type(field, "Second");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(posts).toEqual([{ url: "/api/boards", body: { title: "Second" } }]));
    await waitFor(() => expect(screen.queryByLabelText("New board")).toBeNull());
  });

  it("asks before deleting: Delete… from the menu opens the impact dialog and sends nothing yet", async () => {
    const user = userEvent.setup();
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    await openMenu();
    await user.click(screen.getByRole("menuitem", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog", {}, { timeout: 8000 });
    expect(await within(dialog).findByText("No file is deleted.")).toBeInTheDocument();
    expect(posts).toEqual([]);
  });

  it("archives from the menu", async () => {
    const user = userEvent.setup();
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    await openMenu();
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    await waitFor(() => expect(posts.map((p) => p.url)).toContain("/api/boards/1/archive"));
  });

  it("offers neither Present nor Share for a board with no figures, but still the menu", async () => {
    figures = 0;
    render(<BoardsView />);
    await screen.findByText(/This board has no figures/);
    expect(screen.queryByRole("button", { name: "Present" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share for review" })).toBeNull();
    const menu = await openMenu();
    expect(within(menu).queryByRole("menuitem", { name: "Print or save as PDF" })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: "Delete…" })).toBeInTheDocument();
  });

  it("gives each figure's actions their names as icon buttons with a tooltip", async () => {
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    for (const name of ["Move up", "Move down", "Share this figure", "Remove from board"]) {
      for (const b of screen.getAllByRole("button", { name })) expect(b).toHaveAttribute("title", name);
    }
    // the files are one Export menu, not a PNG icon and an SVG icon that look alike
    expect(screen.queryByRole("link", { name: "Download PNG" })).toBeNull();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Export" })[0]).toBeEnabled()); // the menu loads on demand
    await userEvent.click(screen.getAllByRole("button", { name: "Export" })[0]!);
    expect(await screen.findByRole("menuitem", { name: "Export PNG" })).toHaveAttribute("href", "/api/figures/1/download");
  });
});

describe("the share form", () => {
  it("is not on the page until the header's Share button opens it, and that button is then no longer the loud one", async () => {
    const user = userEvent.setup();
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    const share = screen.getByRole("button", { name: "Share for review" });
    expect(screen.queryByLabelText("Label", { exact: true })).toBeNull();
    expect(screen.queryByRole("button", { name: "Freeze and create link" })).toBeNull();
    expect(share).toHaveAttribute("aria-expanded", "false");
    await user.click(share);
    const label = await screen.findByLabelText("Label", { exact: true });
    await waitFor(() => expect(label).toHaveFocus());
    expect(share).toHaveAttribute("aria-expanded", "true");
    expect(share.className).not.toMatch(/primary/);
    expect(screen.getByRole("button", { name: "Freeze and create link" }).className).toMatch(/primary/);
    expect(screen.getAllByRole("button").filter((b) => /primary/.test(b.className))).toHaveLength(1);
  });

  it("closes with Escape, Close or the Share button, and focus goes back to the Share button each time", async () => {
    const user = userEvent.setup();
    render(<BoardsView />);
    await screen.findByText("Figure 1");
    const share = screen.getByRole("button", { name: "Share for review" });
    await user.click(share);
    await user.type(await screen.findByLabelText("Label", { exact: true }), "Draft");
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Label", { exact: true })).toBeNull();
    expect(share).toHaveFocus();
    await user.click(share);
    await user.click(await screen.findByRole("button", { name: "Close" }));
    expect(screen.queryByRole("button", { name: "Freeze and create link" })).toBeNull();
    expect(share).toHaveFocus();
    await user.click(share);
    await screen.findByLabelText("Label", { exact: true });
    await user.click(share);
    expect(screen.queryByLabelText("Label", { exact: true })).toBeNull();
    expect(share).toHaveFocus();
  });
});
