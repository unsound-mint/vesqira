import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReportSummary, ReportView } from "../api/reports";
import { PageMenu } from "./PageMenu";

const summary = (id: number, title: string, parent = 0): ReportSummary =>
  ({ id, key: `k${id}`, title, revision: 1, updatedAt: "2026-11-11T00:00:00Z", lastAuthor: "owner", agentUnseen: false, published: 0, publishedFrom: 0, parent });
const view = (over: Partial<ReportView> = {}): ReportView =>
  ({ ...summary(2, "Block size", 1), body: "", seenRevision: 1, createdAt: "2026-11-11T00:00:00Z", backlinks: [], publications: [], comments: [], drafts: [], unresolvedLinks: null, blockIds: [], ...over }) as unknown as ReportView;

const list = [summary(1, "Weekly"), summary(2, "Block size", 1), summary(3, "Inside block size", 2), summary(4, "Other")];

function setup(v: ReportView = view()) {
  const on = { onAddChild: vi.fn(), onMove: vi.fn().mockResolvedValue(undefined), onWithdraw: vi.fn().mockResolvedValue(undefined), onDelete: vi.fn().mockResolvedValue(undefined) };
  render(<PageMenu view={v} list={list} {...on} />);
  return on;
}
const open = async (user: ReturnType<typeof userEvent.setup>) => {
  // the trigger is a disabled placeholder until the lazy menu has loaded; the first test in the file pays for importing React
  // Aria, which takes longer than waitFor's default second when the machine is busy
  await waitFor(() => expect(screen.getByRole("button", { name: "More for this page" })).toBeEnabled(), { timeout: 8000 });
  await user.click(screen.getByRole("button", { name: "More for this page" }));
  await screen.findByRole("menu");
};

describe("the page menu", () => {
  it("offers Delete for a page nobody has been shown, and Withdraw for a published one, never both", async () => {
    const user = userEvent.setup();
    setup();
    await open(user);
    expect(screen.getByRole("menuitem", { name: "New page inside" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Move to…" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete…" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Withdraw from readers…" })).toBeNull();
  });

  it("offers Withdraw instead of Delete once the page is published", async () => {
    const user = userEvent.setup();
    setup(view({ publications: [{ revision: 1 }] as unknown as ReportView["publications"] }));
    await open(user);
    expect(screen.getByRole("menuitem", { name: "Withdraw from readers…" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete…" })).toBeNull();
  });

  it("adds a page inside the current one", async () => {
    const user = userEvent.setup();
    const on = setup();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "New page inside" }));
    expect(on.onAddChild).toHaveBeenCalledTimes(1);
  });

  it("deletes only after the confirmation, which names the page and starts on Cancel", async () => {
    const user = userEvent.setup();
    const on = setup();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this page" }, { timeout: 8000 });
    expect(dialog).toHaveTextContent("Delete “Block size” and its history?");
    expect(on.onDelete).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(on.onDelete).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("says how many comments a withdrawal removes", async () => {
    const user = userEvent.setup();
    const on = setup(view({ publications: [{ revision: 1 }] as unknown as ReportView["publications"], comments: [{}, {}] as unknown as ReportView["comments"] }));
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Withdraw from readers…" }));
    const dialog = await screen.findByRole("dialog", { name: "Withdraw from readers" }, { timeout: 8000 });
    expect(dialog).toHaveTextContent("with the 2 comments on it");
    await user.click(screen.getByRole("button", { name: "Withdraw" }));
    expect(on.onWithdraw).toHaveBeenCalledTimes(1);
  });

  it("cancelling a confirmation changes nothing and Escape closes it", async () => {
    const user = userEvent.setup();
    const on = setup();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Delete…" }));
    await screen.findByRole("dialog", {}, { timeout: 8000 });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(on.onDelete).not.toHaveBeenCalled();
  });

  it("moves a page, never into itself or its own descendants, and not to where it already is", async () => {
    const user = userEvent.setup();
    const on = setup();
    await open(user);
    await user.click(screen.getByRole("menuitem", { name: "Move to…" }));
    await screen.findByRole("dialog", { name: "Move this page" }, { timeout: 8000 });
    const place = screen.getByRole("combobox", { name: "Put “Block size” inside" });
    const names = Array.from((place as HTMLSelectElement).options).map((o) => o.text);
    expect(names).toEqual(["Nothing (top level)", "Other", "Weekly"]);
    const move = screen.getByRole("button", { name: "Move" });
    expect(move).toBeDisabled(); // it is already inside Weekly
    await user.selectOptions(place, "Other");
    await user.click(move);
    expect(on.onMove).toHaveBeenCalledWith(4);
  });
});
