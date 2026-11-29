import { useContext, useState } from "react";
import { Autocomplete, Button as AriaButton, Input, Menu, MenuItem, MenuTrigger, OverlayTriggerStateContext, Popover, SearchField } from "react-aria-components";
import type { LucideIcon } from "lucide-react";
import { Icon } from "./Icon";
import b from "./Button.module.css";
import s from "./Picker.module.css";

/** One thing to choose. `detail` is quiet text after the label; the search matches both. */
export type PickerItem = { id: string; label: string; detail?: string };

/** The most rows shown at once: a longer list is narrowed by typing, not scrolled through. */
export const PICKER_LIMIT = 50;

type PanelProps = { label: string; items: PickerItem[]; onChoose: (id: string) => void; emptyText: string; searchPlaceholder: string };

/**
 * A search picker (ADR 0075): a button that opens a field and a list, for choosing one thing out of many by typing part of its
 * name. It is not a command menu (`ui/ActionMenu`): the list is data, so it is filtered and capped. Behaviour is React Aria's
 * Autocomplete over a Menu in a Popover: the field has focus on open, typing filters, the arrow keys move through the rows
 * without leaving the field, Enter chooses, Escape closes and returns focus to the trigger. Not exported from ui/index.ts, like
 * ActionMenu: it brings React Aria with it, so callers load it on demand.
 *
 * `emptyText` is shown when `items` is empty (say what to do about it); "Nothing matches." when only the search hides everything.
 */
export default function Picker({ icon, ...panel }: PanelProps & { icon?: LucideIcon }) {
  return (
    <MenuTrigger>
      <AriaButton className={`${b.btn} ${b.ghost} ${b.sm} ${s.trigger}`}>
        {icon ? <Icon icon={icon} /> : null}
        {panel.label}
      </AriaButton>
      <Popover placement="bottom start" offset={4} className={s.popover}>
        <Panel {...panel} />
      </Popover>
    </MenuTrigger>
  );
}

// Its own component so the query lives only while the popover is open: reopening starts with an empty field.
function Panel({ label, items, onChoose, emptyText, searchPlaceholder }: PanelProps) {
  const [q, setQ] = useState("");
  const overlay = useContext(OverlayTriggerStateContext);
  const needle = q.trim().toLowerCase();
  const shown = (needle ? items.filter((i) => `${i.label} ${i.detail ?? ""}`.toLowerCase().includes(needle)) : items).slice(0, PICKER_LIMIT);
  // the matching is done here, where the cap applies; Autocomplete supplies the keyboard model and the field's wiring
  return (
    <Autocomplete inputValue={q} onInputChange={setQ}>
      <SearchField autoFocus aria-label={searchPlaceholder} className={s.search}>
        <Input
          placeholder={searchPlaceholder}
          className={s.input}
          // a search field spends its first Escape clearing the query; here Escape means "never mind", so it closes at once
          onKeyDown={(e) => { if (e.key === "Escape") overlay?.close(); }}
        />
      </SearchField>
      <Menu
        aria-label={label}
        items={shown}
        className={s.list}
        onAction={(key) => onChoose(String(key))}
        renderEmptyState={() => <p className={s.empty}>{items.length ? "Nothing matches." : emptyText}</p>}
      >
        {(i) => (
          <MenuItem id={i.id} textValue={i.label} className={s.item}>
            <span className={s.label}>{i.label}</span>
            {i.detail ? <span className={s.detail}>{i.detail}</span> : null}
          </MenuItem>
        )}
      </Menu>
    </Autocomplete>
  );
}
