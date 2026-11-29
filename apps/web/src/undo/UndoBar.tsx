import { Redo2, Undo2 } from "lucide-react";
import { Button } from "../ui";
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
 * Undo and Redo for one surface, each naming the command it would reverse ("Undo: move panel"). `iconOnly` is for a toolbar
 * with no room for the words: the buttons are quiet icons whose accessible name is the same text the labelled button shows,
 * so the name of the command is still read and still found. The name is hidden text, not an aria-label, so the buttons stay
 * out of label lookups ("Range" finds the range select, not "Undo: change range"). An icon-only bar leaves the failure
 * notice to the caller (`UndoNotice`) so it does not widen the toolbar.
 */
export function UndoBar({ surface, undoName, redoName, busy = false, error = null, iconOnly = false, onUndo, onRedo, onDismiss }: {
  surface: string;
  undoName: string | null;
  redoName: string | null;
  busy?: boolean;
  error?: string | null;
  iconOnly?: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDismiss?: () => void;
}) {
  const undoLabel = undoName ? `Undo: ${undoName}` : "Undo";
  const redoLabel = redoName ? `Redo: ${redoName}` : "Redo";
  return (
    <div className={iconOnly ? `${s.bar} ${s.icons}` : s.bar} role="group" aria-label={`Undo and redo for the ${surface}`}>
      {iconOnly ? (
        <>
          <Button variant="ghost" className={s.iconBtn} icon={Undo2} disabled={!undoName || busy} onClick={onUndo} title={`${undoLabel} (Ctrl+Z)`}><span className={s.sr}>{undoLabel}</span></Button>
          <Button variant="ghost" className={s.iconBtn} icon={Redo2} disabled={!redoName || busy} onClick={onRedo} title={`${redoLabel} (Ctrl+Shift+Z)`}><span className={s.sr}>{redoLabel}</span></Button>
        </>
      ) : (
        <>
          <Button icon={Undo2} disabled={!undoName || busy} onClick={onUndo} title="Undo (Ctrl+Z)">{undoLabel}</Button>
          <Button icon={Redo2} disabled={!redoName || busy} onClick={onRedo} title="Redo (Ctrl+Shift+Z)">{redoLabel}</Button>
        </>
      )}
      {error && !iconOnly ? <UndoNotice error={error} {...(onDismiss ? { onDismiss } : {})} /> : null}
    </div>
  );
}
