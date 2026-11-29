import { useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "../ui";
import b from "../ui/Button.module.css";
import s from "./Shell.module.css";

/**
 * A rail button: the icon, with its name as text. Beside the map the text is visually hidden (an icon-only button named by
 * hidden text, not aria-label); in the phone-width list the same text is shown, so it reads without hover.
 */
export function RailButton({ icon, label, pressed, onClick }: { icon: LucideIcon; label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-pressed={pressed} className={`${b.btn} ${b.ghost} ${s.railBtn}`} onClick={onClick}>
      <Icon icon={icon} />
      <span className={s.railLabel}>{label}</span>
    </button>
  );
}

/**
 * At phone width the rail is not a column: its buttons open as a list under the title bar from one "Surfaces" button (a
 * disclosure, not an ARIA menu: the items are the same pressed-state buttons the rail has at every width). Opening moves
 * focus to the current surface; Escape or a click outside closes it, and Escape returns focus to the button; choosing a
 * surface closes it. On a wide screen the button is hidden by CSS and `open` has no visible effect.
 */
export function useRailMenu() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const list = nav.current;
    (list?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? list?.querySelector<HTMLElement>("button"))?.focus();
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!list?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const close = useCallback(() => setOpen(false), []);
  return { open, toggle, close, button, nav };
}
