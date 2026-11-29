import { Redo2, Undo2 } from "lucide-react";
import { Button, IconButton } from "../ui";
import s from "./UndoBar.module.css";

/**
 * Undo and Redo for one surface, each naming the command it would reverse ("Undo: move panel"). `iconOnly` is for a toolbar
 * with no room for the words: the buttons are quiet icons whose accessible name is the same text the labelled button shows,
 * so the name of the command is still read and still found.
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
    <div className={s.bar} role="group" aria-label={`Undo and redo for the ${surface}`}>
      {iconOnly ? (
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
      {error ? (
        <p role="alert" className={s.err}>
          {error}{" "}
          {onDismiss ? <button type="button" className={s.link} onClick={onDismiss}>Dismiss</button> : null}
        </p>
      ) : null}
    </div>
  );
}
