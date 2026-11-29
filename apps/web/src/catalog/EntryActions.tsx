import { Suspense, lazy, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { archiveEntry, restoreEntry } from "../api/lifecycle";
import type { EntryKind } from "../api/lifecycle";
import { Button } from "../ui";
import s from "./EntryActions.module.css";

// The dialog brings React Aria with it, so it loads only when someone asks to delete.
const DeleteDialog = lazy(() => import("./DeleteDialog"));

export type EntryChange = "archived" | "restored" | "deleted";

type Entry = { kind: EntryKind; id: number; name: string; archived: boolean };

/**
 * The state and behaviour of Archive, Restore and Delete… for one catalog entry, for a caller that lays the commands out itself
 * (a menu). `archive`, `restore` and `askDelete` are the three commands; `status` is what the person should read after one
 * (`notice`: the archived note; `error`: the failure) and `dialog` is the delete confirmation when it is open. Each renders nothing otherwise.
 * `entry` is null while there is nothing to act on; the state resets when the entry changes.
 */
export function useEntryActions(entry: Entry | null, onChanged: (change: EntryChange) => void | Promise<void>) {
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = entry ? `${entry.kind}:${entry.id}` : "";
  useEffect(() => { setConfirming(false); setNote(null); setErr(null); }, [key]);

  async function change(c: "archived" | "restored") {
    if (!entry) return;
    setBusy(true);
    try {
      await (c === "archived" ? archiveEntry(entry.kind, entry.id) : restoreEntry(entry.kind, entry.id));
      setErr(null);
      setNote(c === "archived" ? `Archived “${entry.name}”. It is hidden from the lists; what uses it keeps working.` : null);
      await onChanged(c);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    }
    setBusy(false);
  }

  const notice: ReactNode = entry?.archived ? <p className={s.note} role="status">{note ?? "Archived: hidden from the lists, still used by whatever refers to it."}</p> : null;
  const error: ReactNode = err ? <p role="alert" className={s.err}>{err}</p> : null;
  const dialog: ReactNode = entry && confirming ? (
    <Suspense fallback={null}>
      <DeleteDialog kind={entry.kind} id={entry.id} name={entry.name} onClose={() => setConfirming(false)} onDeleted={() => { setConfirming(false); void onChanged("deleted"); }} />
    </Suspense>
  ) : null;
  return {
    busy,
    /** After an archive the restore command is "Undo": it takes the archive back. */
    restoreLabel: note ? "Undo" : "Restore",
    archive: () => void change("archived"),
    restore: () => void change("restored"),
    askDelete: () => setConfirming(true),
    notice,
    error,
    dialog,
  };
}

/**
 * Archive (instant, undone with Restore) and Delete… (opens the impact preview) for one catalog entry. Archiving only
 * hides the entry from lists; what refers to it keeps working. Deleting forgets the entry in the catalog and never
 * removes the file it points to (ADR 0041).
 */
export function EntryActions({ kind, id, name, archived, onChanged }: { kind: EntryKind; id: number; name: string; archived: boolean; onChanged: (change: EntryChange) => void | Promise<void> }) {
  const a = useEntryActions({ kind, id, name, archived }, onChanged);
  return (
    <div className={s.wrap}>
      {a.notice}
      <div className={s.row}>
        {archived ? (
          <Button type="button" disabled={a.busy} onClick={a.restore}>{a.restoreLabel}</Button>
        ) : (
          <Button type="button" disabled={a.busy} onClick={a.archive}>Archive</Button>
        )}
        <Button type="button" disabled={a.busy} onClick={a.askDelete}>Delete…</Button>
      </div>
      {a.error}
      {a.dialog}
    </div>
  );
}
