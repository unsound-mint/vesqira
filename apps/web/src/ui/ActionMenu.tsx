import { Button as AriaButton, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Separator } from "react-aria-components";
import type { Key } from "react-aria-components";
import { Check, MoreHorizontal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "./Icon";
import b from "./Button.module.css";
import s from "./ActionMenu.module.css";

/** A command: `onAction` runs it, or `href` makes it a link (`target` and `rel` as on an anchor). `danger` is for the one that deletes. */
export type ActionMenuAction = { id: string; label: string; icon?: LucideIcon; danger?: boolean; disabled?: boolean } & (
  | { onAction: () => void; href?: undefined; target?: undefined; rel?: undefined }
  | { href: string; target?: string; rel?: string; onAction?: undefined }
);
/** A setting that is on or off. Choosing it flips it and leaves the menu open, so the result is seen. */
export type ActionMenuCheck = { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean };
/** `"separator"` draws a hairline between groups. */
export type ActionMenuEntry = ActionMenuAction | ActionMenuCheck | "separator";

type Group = { kind: "actions"; items: ActionMenuAction[] } | { kind: "checks"; items: ActionMenuCheck[] } | { kind: "separator" };

const isCheck = (e: ActionMenuAction | ActionMenuCheck): e is ActionMenuCheck => "checked" in e;

/** Consecutive commands share a section, consecutive settings share one (they are the checkable part of the menu), and a separator never leads, trails or doubles. */
function group(entries: ActionMenuEntry[]): Group[] {
  const out: Group[] = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (e === "separator") {
      if (last && last.kind !== "separator") out.push({ kind: "separator" });
    } else if (isCheck(e)) {
      if (last?.kind === "checks") last.items.push(e);
      else out.push({ kind: "checks", items: [e] });
    } else if (last?.kind === "actions") last.items.push(e);
    else out.push({ kind: "actions", items: [e] });
  }
  while (out[out.length - 1]?.kind === "separator") out.pop();
  return out;
}

/**
 * An overflow menu (ADR 0033, ADR 0075): rare or consequential commands behind one icon button, so a toolbar shows only what
 * is done every time (design-system.md, composition rule 1). Behaviour is React Aria's Menu: the trigger opens it with a click,
 * Enter, Space or the arrow keys, arrows and type-ahead move, Escape closes it and returns focus to the trigger. `label` names
 * the trigger for assistive technology and is its tooltip. Not exported from ui/index.ts, like Modal: it brings React Aria
 * with it, so callers load it on demand. `icon` replaces the "…" when the menu holds one kind of command (Export), so it does
 * not read as a second overflow menu.
 */
export default function ActionMenu({ label, entries, disabled, icon = MoreHorizontal }: { label: string; entries: ActionMenuEntry[]; disabled?: boolean; icon?: LucideIcon }) {
  const groups = group(entries);
  const disabledKeys = entries.flatMap((e) => (e !== "separator" && e.disabled ? [e.id] : []));
  return (
    <MenuTrigger>
      <AriaButton aria-label={label} isDisabled={disabled ?? false} className={`${b.btn} ${b.iconOnly} ${b.ghost} ${b.sm} ${s.trigger}`}>
        <Icon icon={icon} />
      </AriaButton>
      <Popover placement="bottom end" offset={4} className={s.popover}>
        <Menu aria-label={label} className={s.menu} disabledKeys={disabledKeys}>
          {groups.map((g, i) => {
            if (g.kind === "separator") return <Separator key={`sep-${i}`} className={s.sep} />;
            if (g.kind === "checks") {
              const on = new Set<Key>(g.items.filter((c) => c.checked).map((c) => c.id));
              return (
                <MenuSection
                  key={`checks-${i}`}
                  aria-label="Settings"
                  selectionMode="multiple"
                  selectedKeys={on}
                  shouldCloseOnSelect={false}
                  onSelectionChange={(next) => {
                    // the menu reports the whole set; the item whose state differs from the caller's is the one that was chosen
                    const after = next === "all" ? new Set<Key>(g.items.map((c) => c.id)) : next;
                    for (const c of g.items) if (after.has(c.id) !== c.checked) c.onChange(after.has(c.id));
                  }}
                >
                  {g.items.map((c) => (
                    <MenuItem key={c.id} id={c.id} textValue={c.label} className={s.item}>
                      {({ isSelected }) => (
                        <>
                          <span className={s.icon}>{isSelected ? <Icon icon={Check} /> : null}</span>
                          <span className={s.text}>{c.label}</span>
                        </>
                      )}
                    </MenuItem>
                  ))}
                </MenuSection>
              );
            }
            return (
              <MenuSection key={`actions-${i}`} aria-label="Actions">
                {g.items.map((a) => (
                  <MenuItem
                    key={a.id}
                    id={a.id}
                    textValue={a.label}
                    className={`${s.item} ${a.danger ? s.danger : ""}`}
                    {...(a.href !== undefined ? { href: a.href, ...(a.target ? { target: a.target } : {}), ...(a.rel ? { rel: a.rel } : {}) } : { onAction: a.onAction })}
                  >
                    <span className={s.icon}>{a.icon ? <Icon icon={a.icon} /> : null}</span>
                    <span className={s.text}>{a.label}</span>
                  </MenuItem>
                ))}
              </MenuSection>
            );
          })}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
