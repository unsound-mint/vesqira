import { Button, Checkbox, Input, Pill, Select } from "../ui";
import type { Compat, Dataset } from "../api/catalog";
import { FACETS } from "../scene/link";
import type { LinkFacet, LinkGroup, LinkPrefs, Pill as PillSpec } from "../scene/link";
import { datasetLabels } from "./datasetLabels";
import s from "./CompareBar.module.css";

/** The answer to "do these two maps share a grid?": not asked, being asked, answered, or the question failed. */
export type CompatState = { status: "idle" | "loading" } | { status: "ready"; compat: Compat } | { status: "error"; message: string };

/** The answer, once there is one. */
export const compatOf = (c: CompatState): Compat | null => (c.status === "ready" ? c.compat : null);

/** Links only maps that are known to share a grid. Otherwise they sit side by side, unlinked, with the reasons. */
export function linkState(state: CompatState): { linked: boolean; text: string; tone: "ok" | "warn" | "neutral" } {
  const compat = compatOf(state);
  if (!compat) return { linked: false, text: "Checking the grids…", tone: "neutral" };
  return compat.compatible
    ? { linked: true, text: "Same grid: cursor and channel are linked", tone: "ok" }
    : { linked: false, text: "Different or unconfirmed grids: not linked, nothing is resampled", tone: "warn" };
}

/** Everything the link controls show and change (ADR 0042, section 4): the group (null when not linked), what the person chose, the pill's statements. */
export type LinkControls = {
  group: LinkGroup | null;
  prefs: LinkPrefs;
  onPrefs: (patch: Partial<LinkPrefs>) => void;
  pills: PillSpec[];
  /** one sentence about the active pane's channel, for example "B channel 41 is 0.12 km/s from A's 8.00 km/s" */
  channelLine: string | null;
};

/** "Compare with": the one-line picker that sits in the canvas header beside the stage tabs and the undo buttons. */
export function ComparePicker({ hosts = [], datasets, selectedId, compareId, onChange }: {
  hosts?: { id: number; name: string }[];
  datasets: Dataset[];
  selectedId: number;
  compareId: number | null;
  onChange: (id: number | null) => void;
}) {
  const others = datasets.filter((d) => d.id !== selectedId);
  const labels = datasetLabels(others, (id) => hosts.find((h) => h.id === id)?.name ?? "host", { hostAlways: true });
  return (
    <div className={s.picker}>
      <Select inline label="Compare with" value={compareId ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">No comparison</option>
        {others.map((d) => <option key={d.id} value={d.id}>{labels.get(d.id)}</option>)}
      </Select>
    </div>
  );
}

/** What belongs to a comparison once one is chosen: shared scale, link state, link group. Nothing is drawn without one. */
export function CompareBar({ compareId, state, shared = false, canShare = false, shareReason = null, onShared, link }: {
  compareId: number | null;
  state: CompatState;
  shared?: boolean;
  canShare?: boolean;
  shareReason?: string | null;
  onShared?: (on: boolean) => void;
  link?: LinkControls;
}) {
  if (compareId === null) return null;
  const compat = compatOf(state);
  const error = state.status === "error" ? state.message : null;
  const st = linkState(state);
  const both = !!link && link.prefs.members.a && link.prefs.members.b;
  // the pill: the group's own statements when linked; otherwise why they are not (different grids, or a pane left)
  const pills = link?.group
    ? link.pills
    : link && !both && (link.prefs.wcs || compat?.compatible)
      ? [{ text: "Not linked: a pane left the group", tone: "neutral" as const }]
      : [{ text: st.text, tone: st.tone }];
  return (
    <div className={s.bar}>
      {onShared ? (
        <div className={s.state}>
          <Checkbox label="Same colour scale for both maps" checked={shared} disabled={!canShare && !shared} onChange={(e) => onShared(e.target.checked)} />
          {shareReason ? <span className={s.why}>{shareReason}</span> : null}
        </div>
      ) : null}
      <div className={s.state}>
        {error ? <span role="alert" className={s.err}>{error}</span> : pills.map((p) => <Pill key={p.text} tone={p.tone}>{p.text}</Pill>)}
        {link && !error && !link.group && compat && !compat.compatible && !link.prefs.wcs ? (
          <Button onClick={() => link.onPrefs({ wcs: true, members: { a: true, b: true } })}>Link by WCS</Button>
        ) : null}
        {link && !error && !link.group && !both && (link.prefs.wcs || compat?.compatible) ? (
          <Button onClick={() => link.onPrefs({ members: { a: true, b: true } })}>Link again</Button>
        ) : null}
        {compat && !compat.compatible && !link?.group ? (
          <details className={s.why}>
            <summary>Why ({compat.reasons.length})</summary>
            <ul>{compat.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </details>
        ) : null}
      </div>
      {link?.group ? (
        <div className={s.state} role="group" aria-label="Link group">
          <Input label="Group name" value={link.prefs.name} maxLength={60} onChange={(e) => link.onPrefs({ name: e.target.value })} />
          {FACETS.map((f) => (
            <Checkbox key={f.id} label={f.label} checked={link.group!.facets[f.id as LinkFacet] && link.prefs.facets[f.id as LinkFacet]} disabled={f.id === "channel" && !!link.group!.channelRefusal} onChange={(e) => link.onPrefs({ facets: { ...link.prefs.facets, [f.id]: e.target.checked } })} />
          ))}
          <Button onClick={() => link.onPrefs({ members: { ...link.prefs.members, a: false } })}>Unlink map A</Button>
          <Button onClick={() => link.onPrefs({ members: { ...link.prefs.members, b: false } })}>Unlink map B</Button>
        </div>
      ) : null}
      {link?.group && link.channelLine ? <span className={s.why} role="status">{link.channelLine}</span> : null}
    </div>
  );
}
