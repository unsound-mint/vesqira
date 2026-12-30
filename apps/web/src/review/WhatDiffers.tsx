import type { Review } from "../api/boards";
import { paramDiff } from "../compare/diff";
import { ResultsDiff, SettingsDiff } from "../compare/RunDiff";
import s from "./ReviewPage.module.css";

type Item = Review["snapshot"]["items"][number];
type Figure = Exclude<Item, { kind: "job" }>;
type Run = NonNullable<Figure["provenance"]["run"]>;

/** The runs behind a board's figures, once each: a run with several maps on the board is one run. */
function runsOf(items: Item[]): { run: Run; title: string }[] {
  const seen = new Map<string, { run: Run; title: string }>();
  for (const it of items) {
    if (it.kind === "job" || !it.provenance.run) continue;
    const { run } = it.provenance;
    const key = JSON.stringify([run.kind, run.name, run.gitCommit, run.generatedAt, run.params]);
    if (!seen.has(key)) seen.set(key, { run, title: it.title });
  }
  return [...seen.values()];
}

/**
 * What the author sees by ticking two panels, for the reviewer, who asks "why do these differ?" and has no board to tick.
 * Built from the frozen provenance alone, and only for a board of exactly two runs: with more there is no obvious pair.
 */
export function WhatDiffers({ items }: { items: Item[] }) {
  const [a, b, ...more] = runsOf(items);
  if (!a || !b || more.length > 0) return null;
  const sameName = a.run.name === b.run.name;
  const pair = { a: a.run, b: b.run, nameA: sameName ? a.title : a.run.name, nameB: sameName ? b.title : b.run.name };
  return (
    <section className={s.differs} aria-label="What differs">
      <h2 className={s.h2}>What differs</h2>
      {paramDiff(a.run.params, b.run.params).length === 0 ? <p className={s.note}>No recorded setting differs.</p> : null}
      <SettingsDiff {...pair} code />
      <ResultsDiff {...pair} />
      <p className={s.note}>As declared by the runs; Vesqira did not compute or check these numbers.</p>
    </section>
  );
}
