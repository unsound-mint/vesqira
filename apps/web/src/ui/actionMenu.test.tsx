import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import ActionMenu from "./ActionMenu";
import type { ActionMenuEntry } from "./ActionMenu";

function Harness({ onArchive = () => {}, onLink = () => {} }: { onArchive?: () => void; onLink?: () => void }) {
  const [archived, setArchived] = useState(false);
  const entries: ActionMenuEntry[] = [
    { id: "print", label: "Print", href: "#/print/1", target: "_blank", rel: "noopener noreferrer" },
    { id: "arrange", label: "Arrange", disabled: true, onAction: () => {} },
    "separator",
    { id: "show", label: "Show archived", checked: archived, onChange: setArchived },
    "separator",
    { id: "delete", label: "Delete…", danger: true, onAction: onArchive },
  ];
  return (
    <>
      <ActionMenu label="More board actions" entries={entries} />
      <output aria-label="state">{archived ? "showing archived" : "hiding archived"}</output>
      <a href="#x" onClick={onLink}>after</a>
    </>
  );
}

describe("ActionMenu", () => {
  it("opens on click, names the trigger, and shows menu items", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "More board actions" });
    expect(trigger).toHaveAttribute("aria-haspopup", "true");
    await user.click(trigger);
    expect(await screen.findByRole("menu", { name: "More board actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Delete…" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Arrange" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("menuitem", { name: "Print" })).toHaveAttribute("href", "#/print/1");
    expect(screen.getByRole("menuitem", { name: "Print" })).toHaveAttribute("target", "_blank");
  });

  it("opens from the keyboard, Escape closes it and focus goes back to the trigger", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    const trigger = screen.getByRole("button", { name: "More board actions" });
    expect(trigger).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("menu").contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("runs the chosen item once and closes", async () => {
    const user = userEvent.setup();
    const onArchive = vi.fn();
    render(<Harness onArchive={onArchive} />);
    await user.click(screen.getByRole("button", { name: "More board actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete…" }));
    expect(onArchive).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("does not run a disabled item", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "More board actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Arrange" }));
    expect(screen.getByRole("menu")).toBeInTheDocument(); // nothing happened, so nothing closed it
  });

  it("flips a setting, tells the caller, and stays open so the result is seen", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "More board actions" }));
    const item = await screen.findByRole("menuitemcheckbox", { name: "Show archived" });
    expect(item).toHaveAttribute("aria-checked", "false");
    await user.click(item);
    expect(screen.getByLabelText("state")).toHaveTextContent("showing archived");
    expect(screen.getByRole("menuitemcheckbox", { name: "Show archived" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Show archived" }));
    expect(screen.getByLabelText("state")).toHaveTextContent("hiding archived");
  });
});
