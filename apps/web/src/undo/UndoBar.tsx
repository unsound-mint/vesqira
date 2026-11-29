import { Redo2, Undo2 } from "lucide-react";
import { Button, IconButton } from "../ui";
import s from "./UndoBar.module.css";

/** Why the last undo or redo failed, with a way to dismiss it. */
export function UndoNotice({ error, onDismiss }: { error: string; onDismiss?: () => void }) {
  return (
    <p role="alert" className={s.err}>
      {error}{" "}
      {onDismiss ? <button type="button" className={s.link} onClick={onDismiss}>Dismiss</button> : null}
    </p>
  );
}

/**
 * Undo and Redo for one surface, each naming the command it would reverse ("Undo: move panel"). `compact` is for a toolbar:
 * two icon buttons with the same accessible names, and the failure notice is left to the caller (`UndoNotice`) so it does not
 * widen the toolbar.
 */
export function UndoBar({ surface, undoName, redoName, busy = false, error = null, compact = false, onUndo, onRedo, onDismiss }: {
  surface: string;
  undoName: string | null;
  redoName: string | null;
  busy?: boolean;
  error?: string | null;
  compact?: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDismiss?: () => void;
}) {
  const undoLabel = undoName ? `Undo: ${undoName}` : "Undo";
  const redoLabel = redoName ? `Redo: ${redoName}` : "Redo";
  return (
    <div className={s.bar} role="group" aria-label={`Undo and redo for the ${surface}`}>
      {compact ? (
        <>
          <IconButton icon={Undo2} label={undoLabel} title={`${undoLabel} (Ctrl+Z)`} disabled={!undoName || busy} onClick={onUndo} />
          <IconButton icon={Redo2} label={redoLabel} title={`${redoLabel} (Ctrl+Shift+Z)`} disabled={!redoName || busy} onClick={onRedo} />
        </>
      ) : (
        <>
          <Button icon={Undo2} disabled={!undoName || busy} onClick={onUndo} title="Undo (Ctrl+Z)">{undoLabel}</Button>
          <Button icon={Redo2} disabled={!redoName || busy} onClick={onRedo} title="Redo (Ctrl+Shift+Z)">{redoLabel}</Button>
        </>
      )}
      {error && !compact ? <UndoNotice error={error} {...(onDismiss ? { onDismiss } : {})} /> : null}
    </div>
  );
}
