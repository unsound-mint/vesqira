import { Button } from "../ui";
import type { Figure } from "../api/boards";
import { bytes } from "../catalog/format";
import { paramDiff } from "../compare/diff";
import { ResultsDiff, RunCode, SettingsDiff } from "../compare/RunDiff";
import t from "../compare/RunDiff.module.css";
import s from "./BoardCompare.module.css";

/** Same name and size is a reason to suspect the same input, not a proof; identity is never claimed from them. */
function inputVerdict(a: Figure, b: Figure): string {
  const x = a.provenance.source;
  const y = b.provenance.source;
  const same = x.name === y.name && x.sizeBytes === y.sizeBytes;
  return same ? "Same file name and size; that suggests the same input but the files were not compared byte for byte." : "The inputs differ in name or size.";
}

/** "What differs" between two board panels, built only from what each figure's run declared. Nothing here is computed from data. */
export function BoardCompare({ a, b, onCompare }: { a: Figure; b: Figure; onCompare?: (datasetIdA: number, datasetIdB: number) => void }) {
  const ra = a.provenance.run;
  const rb = b.provenance.run;
  const both = ra && rb;
  const settingsDiffer = both ? paramDiff(ra.params, rb.params).length > 0 : false;
  const na = ra?.name ?? a.title;
  const nb = rb?.name ?? b.title;
  const ca = a.provenance.view.channel;
  const cb = b.provenance.view.channel;
  const sa = a.provenance.source;
  const sb = b.provenance.source;
  const channel = (c: number | undefined) => (c === undefined ? "not stated" : String(c + 1));
  return (
    <section className={s.wrap} aria-label="What differs">
      <h3 className={s.h}>Compare · {na} vs {nb}</h3>
      {!ra ? <p className={s.note}>No run is recorded for {a.title}.</p> : null}
      {!rb ? <p className={s.note}>No run is recorded for {b.title}.</p> : null}
      {both ? (
        settingsDiffer ? <SettingsDiff a={ra} b={rb} nameA={na} nameB={nb} /> : <p className={s.note}>No recorded setting differs.</p>
      ) : null}
      <table className={t.table}>
        <thead><tr><th scope="col">Aspect</th><th scope="col">{na}</th><th scope="col">{nb}</th></tr></thead>
        <tbody>
          <tr><th scope="row">Code</th><td><RunCode run={ra} /></td><td><RunCode run={rb} /></td></tr>
          <tr><th scope="row">Input</th><td className="mono">{sa.name}, {bytes(sa.sizeBytes)}</td><td className="mono">{sb.name}, {bytes(sb.sizeBytes)}</td></tr>
          {ca !== cb ? <tr><th scope="row">View</th><td>channel {channel(ca)}</td><td>channel {channel(cb)}</td></tr> : null}
        </tbody>
      </table>
      <p className={s.note}>{inputVerdict(a, b)}</p>
      {ca !== cb ? <p className={s.note}>The panels show different channels: that is a difference in the view, not in the runs.</p> : null}
      {both ? <ResultsDiff a={ra} b={rb} nameA={na} nameB={nb} /> : null}
      <p className={s.note}>As declared by the runs; Vesqira did not compute or check these numbers.</p>
      {onCompare && a.datasetId !== null && b.datasetId !== null ? <div><Button type="button" onClick={() => onCompare(a.datasetId!, b.datasetId!)}>Open both maps side by side</Button></div> : null}
    </section>
  );
}
