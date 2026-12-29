import type { Provenance } from "../api/boards";
import { metricRows, paramDiff } from "./diff";
import s from "./RunDiff.module.css";

type Run = NonNullable<Provenance["run"]>;
type Pair = { a: Run; b: Run; nameA: string; nameB: string };

/** The commit a run declared, and whether the run can be reproduced from it. */
export function RunCode({ run }: { run: Run | undefined }) {
  if (!run) return "no run recorded";
  if (!run.gitCommit) return "no commit recorded";
  return (
    <>
      <span className="mono">{run.gitCommit.slice(0, 12)}{run.dirty ? "-dirty" : ""}</span>
      {run.reproducibleFromCommit ? null : <span className={s.flag}> not reproducible from the commit</span>}
    </>
  );
}

/** The settings two runs recorded differently. `code` adds the row that says which commit each ran. Renders nothing when there is no row. */
export function SettingsDiff({ a, b, nameA, nameB, code = false }: Pair & { code?: boolean }) {
  const diffs = paramDiff(a.params, b.params);
  if (diffs.length === 0 && !code) return null;
  return (
    <table className={s.table}>
      <caption>Settings that differ ({diffs.length})</caption>
      <thead><tr><th scope="col">Setting</th><th scope="col">{nameA}</th><th scope="col">{nameB}</th></tr></thead>
      <tbody>
        {diffs.map((d) => <tr key={d.key}><th scope="row">{d.key}</th><td className="mono">{d.a}</td><td className="mono">{d.b}</td></tr>)}
        {code ? <tr><th scope="row">Code</th><td><RunCode run={a} /></td><td><RunCode run={b} /></td></tr> : null}
      </tbody>
    </table>
  );
}

/** The results two runs declared, side by side, each with whether the two numbers may be compared. */
export function ResultsDiff({ a, b, nameA, nameB }: Pair) {
  const results = metricRows(a.metrics ?? [], b.metrics ?? []);
  if (results.length === 0) return null;
  return (
    <table className={s.table}>
      <caption>Results ({results.length})</caption>
      <thead><tr><th scope="col">Result</th><th scope="col">{nameA}</th><th scope="col">{nameB}</th><th scope="col">Comparable?</th></tr></thead>
      <tbody>{results.map((r) => <tr key={r.key}><th scope="row">{r.key}</th><td className="mono">{r.a}</td><td className="mono">{r.b}</td><td>{r.basis}</td></tr>)}</tbody>
    </table>
  );
}
