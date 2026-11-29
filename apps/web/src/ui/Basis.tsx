import type { ReactNode } from "react";
import s from "./Basis.module.css";

/** A full stop that ends a sentence: followed by a space and a capital, digit, quote or bracket, and not the end of e.g., i.e. or vs. */
const SENTENCE_END = /(?<!\b(?:e\.g|i\.e|vs|cf|approx))[.!?](?=\s+[A-Z0-9“"‘'(])/;

/**
 * What a Basis note says up front, always a whole statement, never cut at a character count and never ended with an ellipsis:
 * the first sentence; and when that sentence is longer than `max` characters, its first clause (up to the first "; ") with a
 * full stop. The whole text goes behind the disclosure, so nothing is dropped, only moved one click away. Equal to the trimmed
 * text when there is nothing more to say.
 */
export function leadSentence(text: string, max = 110): string {
  const t = text.trim();
  const end = t.search(SENTENCE_END);
  const first = end === -1 ? t : t.slice(0, end + 1);
  if (first.length <= max) return first;
  const semi = first.indexOf("; ");
  return semi > 0 ? `${first.slice(0, semi)}.` : first;
}

/**
 * A one-line summary with the long text behind a "Basis" disclosure: how a number or a placement was obtained (provenance,
 * conventions, caveats) is always one click away and never crowds the line the eye needs. Keyboard and screen readers get
 * the native <details>. Without `children` it is just the line.
 */
export function Basis({ summary, label = "Basis", tone = "note", role, children }: { summary: ReactNode; label?: string; tone?: "note" | "quiet" | "warn"; role?: "alert" | "status" | "note"; children?: ReactNode }) {
  return (
    <div className={s.basis}>
      <p className={tone === "warn" ? s.warn : tone === "quiet" ? s.quiet : s.summary} role={role}>{summary}</p>
      {children ? (
        <details className={s.details}>
          <summary className={s.toggle}>{label}</summary>
          <div className={s.body}>{children}</div>
        </details>
      ) : null}
    </div>
  );
}

/**
 * A note shown as its first sentence (see leadSentence) with the whole text behind "Basis". A note that is one short sentence is
 * just the line.
 */
export function BasisNote({ text, label, tone }: { text: string; label?: string; tone?: "note" | "quiet" }) {
  const lead = leadSentence(text);
  if (lead === text.trim()) return <Basis summary={lead} {...(tone ? { tone } : {})} />;
  return <Basis summary={lead} {...(label ? { label } : {})} {...(tone ? { tone } : {})}>{text}</Basis>;
}
