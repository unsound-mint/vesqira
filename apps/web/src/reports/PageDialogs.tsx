import { useState } from "react";
import type { ReportSummary, ReportView } from "../api/reports";
import { Button, Select } from "../ui";
import { Modal, ModalActions } from "../ui/Modal";
import { subtree } from "./tree";
import s from "./PageDialogs.module.css";

export type PageDialogKind = "move" | "withdraw" | "delete";

/**
 * What the page menu's Move, Withdraw and Delete ask before they act. Withdrawing and deleting say exactly what they
 * remove, and Cancel is focused first so Enter never destroys anything. The dialog closes when the command has finished;
 * the caller reports a failure itself, so a failed command closes it too.
 */
export default function PageDialogs({ kind, view, list, onMove, onWithdraw, onDelete, onClose }: {
  kind: PageDialogKind;
  view: ReportView;
  list: ReportSummary[];
  onMove: (parent: number) => Promise<void>;
  onWithdraw: () => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(String(view.parent));
  async function run(f: () => Promise<void>) {
    setBusy(true);
    try {
      await f();
      onClose();
    } finally {
      setBusy(false);
    }
  }
  if (kind === "move") {
    const blocked = subtree(list, view.id);
    const places = list.filter((r) => !blocked.has(r.id)).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
    return (
      <Modal label="Move this page" onClose={onClose} size="sm">
        <h2 className={s.title}>Move “{view.title}”</h2>
        <Select label={`Put “${view.title}” inside`} autoFocus value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="0">Nothing (top level)</option>
          {places.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
        </Select>
        <ModalActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || target === String(view.parent)} onClick={() => void run(() => onMove(Number(target)))}>Move</Button>
        </ModalActions>
      </Modal>
    );
  }
  if (kind === "withdraw") {
    const comments = view.comments.length;
    return (
      <Modal label="Withdraw from readers" onClose={onClose} size="sm">
        <h2 className={s.title}>Withdraw “{view.title}” from readers?</h2>
        <p className={s.text}>
          Readers lose “{view.title}”: every published revision and its pictures are deleted from the publish server
          {comments ? `, with the ${comments} comment${comments === 1 ? "" : "s"} on it` : ""}. Your draft stays, and you can publish it again later as revision 1.
        </p>
        <ModalActions>
          <Button autoFocus onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy} onClick={() => void run(onWithdraw)}>Withdraw</Button>
        </ModalActions>
      </Modal>
    );
  }
  return (
    <Modal label="Delete this page" onClose={onClose} size="sm">
      <h2 className={s.title}>Delete “{view.title}”?</h2>
      <p className={s.text}>Delete “{view.title}” and its history? Pages inside it move up a level. This cannot be undone.</p>
      <ModalActions>
        <Button autoFocus onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={busy} onClick={() => void run(onDelete)}>Delete</Button>
      </ModalActions>
    </Modal>
  );
}
