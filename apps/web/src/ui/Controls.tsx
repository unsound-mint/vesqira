import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { Icon } from "./Icon";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import s from "./Controls.module.css";

/** Native checkbox, restyled: forms, labels and screen readers keep working. */
export function Checkbox({ label, ...rest }: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={s.row}>
      <input type="checkbox" className={s.check} {...rest} />
      <span>{label}</span>
    </label>
  );
}

export function Switch({ label, ...rest }: { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "role">) {
  return (
    <label className={s.row}>
      <input type="checkbox" role="switch" className={s.switch} {...rest} />
      <span>{label}</span>
    </label>
  );
}

/**
 * `description` is a plain sentence under the field, read with it. `inline` puts the label beside the field instead of over it
 * (tool panels and toolbars, design-system rule 4): the label column is `--field-label-w`, 96px unless a parent sets another width
 * (`auto` for a short prefix in a toolbar). The label stays the select's accessible name either way.
 */
export function Select({ label, description, inline = false, children, "aria-describedby": extra, ...rest }: { label: string; description?: string; inline?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  const descId = `${id}-desc`;
  const described = [description ? descId : "", extra ?? ""].filter(Boolean).join(" "); // a caller's own description is added, never replaces this one
  return (
    <div className={inline ? s.fieldInline : s.field}>
      <label htmlFor={id} className={inline ? s.labelInline : s.label}>{label}</label>
      <div className={s.selectWrap}>
        <select id={id} className={s.select} aria-describedby={described || undefined} {...rest}>{children}</select>
        <span className={s.chevron}><Icon icon={ChevronDown} /></span>
      </div>
      {description ? <span id={descId} className={inline ? s.hintInline : s.hint}>{description}</span> : null}
    </div>
  );
}

/** `hint` is a short gloss under the field ("1 day" for a time limit of 1-00:00:00), read with the field; nothing shows when it is empty. `description` is a plain sentence under it. */
export function Input({ label, hint, description, "aria-describedby": extra, ...rest }: { label: string; hint?: string; description?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const descId = `${id}-desc`;
  const described = [hint ? hintId : "", description ? descId : "", extra ?? ""].filter(Boolean).join(" "); // a caller's own description is added, never replaces these
  return (
    <div className={s.field}>
      <label htmlFor={id} className={s.label}>{label}</label>
      <input id={id} className={s.input} aria-describedby={described || undefined} {...rest} />
      {hint ? <span id={hintId} className={s.hint}>= {hint}</span> : null}
      {description ? <span id={descId} className={s.hint}>{description}</span> : null}
    </div>
  );
}

type TextAreaProps = {
  description?: string;
  /** Geist Mono at 12/16 for code, scripts and one-item-per-line lists; prose stays sans. */
  mono?: boolean;
} & TextareaHTMLAttributes<HTMLTextAreaElement> &
  ({ label: string } | { label?: undefined; "aria-label": string });

/**
 * Multi-line field with the label over it, like `Input`. A field with no visible label (a reply box under a message, where the
 * message is the label) takes `aria-label` instead; one of the two is required, so the field always has an accessible name.
 * `description` is a plain sentence under the field, read with it. Three rows unless the caller gives `rows`; the field resizes
 * vertically only.
 */
export function TextArea({ label, description, mono = false, rows = 3, id: given, className, "aria-describedby": extra, ...rest }: TextAreaProps) {
  const auto = useId();
  const id = given ?? auto;
  const descId = `${id}-desc`;
  const described = [description ? descId : "", extra ?? ""].filter(Boolean).join(" "); // a caller's own description is added, never replaces this one
  return (
    <div className={s.field}>
      {label ? <label htmlFor={id} className={s.label}>{label}</label> : null}
      <textarea id={id} rows={rows} className={[s.area, mono ? s.mono : "", className ?? ""].filter(Boolean).join(" ")} aria-describedby={described || undefined} {...rest} />
      {description ? <span id={descId} className={s.hint}>{description}</span> : null}
    </div>
  );
}

/** Native range input. Arrow keys, Home/End and PageUp/PageDown come from the browser. */
export function Slider({ label, valueText, hideValue, style, ...rest }: { label: string; valueText?: string; hideValue?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const id = useId();
  // the filled part of the track follows the value
  const lo = Number(rest.min ?? 0);
  const hi = Number(rest.max ?? 100);
  const v = Number(rest.value ?? rest.defaultValue ?? lo);
  const fill = hi > lo ? Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100)) : 0;
  return (
    <div className={s.field}>
      <div className={s.labelRow}>
        <label htmlFor={id} className={s.label}>{label}</label>
        {valueText && !hideValue ? <output htmlFor={id} className={s.value}>{valueText}</output> : null}
      </div>
      <input id={id} type="range" className={s.range} aria-valuetext={valueText} style={{ ...style, ["--p" as string]: `${fill}%` }} {...rest} />
    </div>
  );
}
