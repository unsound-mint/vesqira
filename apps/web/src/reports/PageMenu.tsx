import { lazy, Suspense, useEffect, useState } from "react";
import { FilePlus, FolderInput, MoreHorizontal, Trash2, Undo2 } from "lucide-react";
import type { ReportSummary, ReportView } from "../api/reports";
import { IconButton } from "../ui";
import type { ActionMenuEntry } from "../ui/ActionMenu";
import type { PageDialogKind } from "./PageDialogs";

// React Aria comes with both, so they load when the report toolbar is first shown, not with the shell.
const ActionMenu = lazy(() => import("../ui/ActionMenu"));
const PageDialogs = lazy(() => import("./PageDialogs"));

const LABEL = "More for this page";

/**
 * The less frequent things done to a page, kept out of the bar: a page inside it, moving it, taking it back from
 * readers, deleting it. The menu only chooses; Move, Withdraw and Delete each open a dialog that says what happens.
 */
export function PageMenu({ view, list, onAddChild, onMove, onWithdraw, onDelete }: {
  view: ReportView;
  list: ReportSummary[];
  onAddChild: () => void;
  onMove: (parent: number) => Promise<void>;
  onWithdraw: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [dialog, setDialog] = useState<PageDialogKind | null>(null);
  useEffect(() => setDialog(null), [view.id]);
  const published = view.publications.length > 0;
  const entries: ActionMenuEntry[] = [
    { id: "child", label: "New page inside", icon: FilePlus, onAction: onAddChild },
    { id: "move", label: "Move to…", icon: FolderInput, onAction: () => setDialog("move") },
    "separator",
    published
      ? { id: "withdraw", label: "Withdraw from readers…", icon: Undo2, danger: true, onAction: () => setDialog("withdraw") }
      : { id: "delete", label: "Delete…", icon: Trash2, danger: true, onAction: () => setDialog("delete") },
  ];
  return (
    <>
      <Suspense fallback={<IconButton icon={MoreHorizontal} label={LABEL} disabled />}>
        <ActionMenu label={LABEL} entries={entries} />
      </Suspense>
      {dialog ? (
        <Suspense fallback={null}>
          <PageDialogs kind={dialog} view={view} list={list} onMove={onMove} onWithdraw={onWithdraw} onDelete={onDelete} onClose={() => setDialog(null)} />
        </Suspense>
      ) : null}
    </>
  );
}
