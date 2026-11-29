import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, ChevronDown, HardDriveDownload, LayoutGrid, MoreHorizontal, Plus, Printer, RotateCcw, Share2, Trash2 } from "lucide-react";
import { AccessBadge, Button, Checkbox, Icon, IconButton, Input, Select, formatWhen } from "../ui";
import type { ActionMenuEntry } from "../ui/ActionMenu";
import { addToBoard, createBoard, figurePreviewUrl, getBoard, listBoards, listSnapshots, publish, revokeSnapshot, snapshotComments, ownerReply, preflight, OUTCOME_TEXT } from "../api/boards";
import { boardStack, moveItem, removeItem, resolveComment, setNote } from "../undo/boardCommands";
import { useUndoStack } from "../undo/useUndoStack";
import { useUndoKeys } from "../undo/keys";
import { UndoBar, UndoNotice } from "../undo/UndoBar";
import { Threads } from "./Threads";
// loaded when someone presents: it brings the modal primitives (ADR 0033), which the rest of the app does not need
const PresentView = lazy(() => import("./PresentView").then((m) => ({ default: m.PresentView })));
// the overflow menu brings React Aria with it too, so the toolbar shows a disabled stand-in until it has loaded
const ActionMenu = lazy(() => import("../ui/ActionMenu"));
import { markSeen, readSeen } from "./seen";
import { readBase, reviewLink, saveBase } from "./reviewBase";
import { accessRefusal } from "../api/access";
import type { AccessRefusal } from "../api/access";
import { PreflightRound, RoundChangesList } from "./RoundHistory";
import type { Board, Comment, Figure, FigureItem, Preflight, Snapshot } from "../api/boards";
import type { NewerNotice } from "../api/catalog";
import { NewerNotices } from "../catalog/NewerNotices";
import { FigureRedraw } from "./FigureRedraw";
import { listDatasets } from "../api/catalog";
import type { Dataset } from "../api/catalog";
import { listRuns } from "../api/runs";
import type { Run } from "../api/runs";
import { SweepGrid } from "../sweeps/SweepGrid";
import { defaultOutput, JobFrame, JobLines, jobIsActive, LiveResult } from "./JobPanel";
import { useEntryActions } from "../catalog/EntryActions";
import type { EntryChange } from "../catalog/EntryActions";
import { BoardOfflineSheet } from "../catalog/OfflineAction";
import { RunLine } from "./RunLine";
import { BoardCompare } from "./BoardCompare";
import { BoardGrid } from "./BoardGrid";
import type { GridTools } from "./BoardGrid";
import s from "./BoardsView.module.css";
import { PushButton } from "../push/PushButton";
import { ShareFigureButton } from "./ShareFigureButton";
import { FigureShares } from "./FigureShares";
import { channelText } from "./channelText";

export function provenanceLine(p: Figure["provenance"]): string {
  const v = p.view;
  const parts = [p.source.name];
  const ch = channelText(p);
  if (ch) parts.push(ch);
  if (v.kind) parts.push(v.kind);
  return parts.join(" · ");
}

/** One line over the figures when some of them were drawn from data that has a newer result or changed (ADR 0053). Never swaps anything. */
function BoardNewerLine({ board, newer }: { board: Board; newer: Record<string, NewerNotice[]> }) {
  const n = board.items.filter((it) => it.kind !== "job" && (newer[String(it.figure.id)]?.length ?? 0) > 0).length;
  if (n === 0) return null;
  return <p role="status" className={s.note}>{n === 1 ? "1 figure on this board was" : `${n} figures on this board were`} drawn from data that has a newer result or has changed. Each says what differs; nothing was redrawn or swapped.</p>;
}

/** Research board: a mutable draft of pinned figures. Sharing freezes it. */
export function BoardsView({ onCompare, newer }: { onCompare?: (datasetIdA: number, datasetIdB: number) => void; newer?: Record<string, NewerNotice[]> } = {}) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [id, setId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [snaps, setSnaps] = useState<Snapshot[]>([]);
  const [label, setLabel] = useState("");
  const [hours, setHours] = useState("336");
  const [link, setLink] = useState<string | null>(null);
  const [base, setBase] = useState(readBase);
  const [sharesKey, setSharesKey] = useState(0); // bumped when a figure is shared from a card, so the list of figure links reloads
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [question, setQuestion] = useState("");
  const [replaces, setReplaces] = useState(false);
  const [reason, setReason] = useState("");
  const [pre, setPre] = useState<Preflight | null>(null);
  const [refusal, setRefusal] = useState<(AccessRefusal & { status: number }) | null>(null); // a publication refused for its access labels (ADR 0069)
  const [presenting, setPresenting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false); // the "New board" field is open
  const [offline, setOffline] = useState(false); // the "Prepare for offline" sheet is open
  const [tools, setTools] = useState<GridTools | null>(null); // the grid's layout commands, for the menu
  const [snapsLoaded, setSnapsLoaded] = useState(false); // "Not shared yet" is only said once the list has been read
  const [sharing, setSharing] = useState(false); // the "Share for review" form is open; the header's Share button opens it
  const shareRef = useRef<HTMLElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null); // to find the Share button again: ui/Button takes no ref
  const [ticked, setTicked] = useState<number[]>([]); // item positions ticked for "what differs", oldest first; at most two
  const now = Date.now(); // elapsed times are as of the last render; the 30 s poll refreshes them
  const [seenAt, setSeenAt] = useState<Record<number, number>>({}); // when each snapshot was last opened, before this visit

  const reload = useCallback(async (keep?: number | null) => {
    try {
      const bs = await listBoards(showArchived ? { archived: "all" } : {});
      // the list says where each job is but not how far; keep the progress already read until the next poll replaces it
      setBoards((prev) => bs.map((nb) => {
        const old = prev.find((x) => x.id === nb.id);
        return old ? { ...nb, items: nb.items.map((it) => {
          const was = old.items.find((o) => o.kind === "job" && it.kind === "job" && o.job.id === it.job.id);
          return it.kind === "job" && was?.kind === "job" && was.job.progress && jobIsActive(it.job) && !it.job.progress ? { ...it, job: { ...it.job, progress: was.job.progress } } : it;
        }) } : nb;
      }));
      setId((cur) => keep ?? cur ?? bs[0]?.id ?? null);
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load boards.");
    }
  }, [showArchived]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const board = boards.find((b) => b.id === id) ?? null;
  const picked = board ? ticked.map((pos) => board.items.find((x) => x.position === pos)).filter((x): x is FigureItem => x !== undefined && x.kind !== "job") : [];

  // Panels that follow a job: the list carries the job's state, the single-board call also reads its log for progress.
  const replaceBoard = useCallback((b: Board) => setBoards((cur) => cur.map((x) => (x.id === b.id ? b : x))), []);
  const live = board?.items.some((it) => it.kind === "job" && jobIsActive(it.job)) ?? false;
  const boardId = board?.id ?? null;
  useEffect(() => {
    if (!live || boardId === null) return;
    let stopped = false;
    const poll = () => getBoard(boardId).then((b) => { if (!stopped) replaceBoard(b); }).catch(() => undefined); // the next poll tries again
    void poll();
    const t = setInterval(poll, 30_000);
    return () => { stopped = true; clearInterval(t); };
  }, [live, boardId, replaceBoard]);

  // A job that became a run: the run and its dataset are needed to draw the result.
  const [lookup, setLookup] = useState<{ runs: Run[]; datasets: Dataset[] }>({ runs: [], datasets: [] });
  const wantRuns = board?.items.some((it) => it.kind === "job" && it.job.runId !== null && !lookup.runs.some((r) => r.id === it.job.runId)) ?? false;
  useEffect(() => {
    if (!wantRuns) return;
    let stopped = false;
    void Promise.all([listRuns(), listDatasets()]).then(([runs, datasets]) => { if (!stopped) setLookup({ runs, datasets }); }).catch((e: Error) => setErr(e.message));
    return () => { stopped = true; };
  }, [wantRuns, board?.items.length]);
  // A third tick replaces the oldest one, so a keyboard user never meets a disabled box and has to untick first.
  const tick = (pos: number, on: boolean) => setTicked((cur) => (on ? [...cur.filter((x) => x !== pos), pos].slice(-2) : cur.filter((x) => x !== pos)));
  useEffect(() => {
    setLink(null);
    setTicked([]);
    setOffline(false);
    setSharing(false);
    setSnapsLoaded(false);
    if (boardId !== null) listSnapshots(boardId).then((l) => { setSnaps(l); setSnapsLoaded(true); }).catch(() => setSnaps([]));
    else setSnaps([]);
  }, [boardId]);

  // Undo and redo of this board's edits (ADR 0057). The stack outlives this screen; publishing and replies are not commands.
  const stack = board ? boardStack(board.id) : null;
  const undo = useUndoStack(stack);
  const afterUndo = async () => {
    await reload(id);
    const open = Object.keys(comments).map(Number); // threads on screen show the state the undo just changed
    if (open.length > 0) setComments(Object.fromEntries(await Promise.all(open.map(async (sid) => [sid, await snapshotComments(sid)] as const))));
  };
  const doUndo = () => { if (!stack || !undo.undoName || undo.busy) return false; void stack.undo().then(afterUndo).catch(() => undefined); return true; };
  const doRedo = () => { if (!stack || !undo.redoName || undo.busy) return false; void stack.redo().then(afterUndo).catch(() => undefined); return true; };
  useUndoKeys(!presenting, { undo: doUndo, redo: doRedo });

  async function run(f: () => Promise<unknown>) {
    try {
      await f();
      await reload(id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That did not work.");
    }
  }

  async function share(confirmAccess = false) {
    if (!board) return;
    try {
      const prev = snaps.find((x) => !x.revoked && !x.supersededBy);
      const r = await publish(board.id, label, Number(hours), { question, ...(replaces && prev ? { supersedes: prev.id, reason } : {}), ...(confirmAccess ? { confirmAccess: true } : {}) });
      setPre(null);
      setRefusal(null);
      saveBase(base);
      setLink(reviewLink(base, r.reviewPath));
      setSnaps(await listSnapshots(board.id));
      setSnapsLoaded(true);
      setErr(null);
    } catch (e) {
      const ref = accessRefusal(e);
      if (ref) {
        setRefusal(ref);
        setErr(null);
        return;
      }
      setErr(e instanceof Error ? e.message : "Could not share the board.");
    }
  }

  const status = (sn: Snapshot) => (sn.revoked ? "Revoked" : new Date(sn.expiresAt) < new Date() ? "Expired" : "Active");

  // Archive, Restore and Delete… for the open board: the commands are in the menu, what they say back is under the toolbar.
  const entry = useEntryActions(board ? { kind: "boards", id: board.id, name: board.title, archived: board.archived === true } : null, async (c: EntryChange) => {
    if (c === "deleted" || (c === "archived" && !showArchived)) setId(null);
    await reload(c === "restored" && board ? board.id : null);
  });

  const hasItems = (board?.items.length ?? 0) > 0;
  const createBoardNow = () => {
    if (!name.trim()) return;
    void createBoard(name.trim()).then((b) => { setName(""); setCreating(false); return reload(b.id); }).catch((x: Error) => setErr(x.message));
  };
  // The one loud action is sharing. Its form is the "Share for review" section below the panels and exists only while it is open:
  // opening scrolls to it and moves focus into it, closing (the button again, Close, or Escape) puts focus back on the button.
  useEffect(() => {
    if (!sharing) return;
    const el = shareRef.current;
    if (!el) return;
    const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView?.({ behavior: calm ? "auto" : "smooth", block: "start" });
    el.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
  }, [sharing]);
  const closeShare = () => {
    setSharing(false);
    setPre(null);
    setRefusal(null);
    setLink(null); // shown once: it is not kept for a later opening
    toolbarRef.current?.querySelector<HTMLElement>("[aria-controls=board-share]")?.focus();
  };
  const menu: ActionMenuEntry[] = [
    { id: "new", label: "New board…", icon: Plus, onAction: () => setCreating(true) },
    ...(board ? [{ id: "offline", label: "Prepare for offline…", icon: HardDriveDownload, onAction: () => setOffline(true) }] : []),
    ...(board && hasItems ? [
      { id: "print", label: "Print or save as PDF", icon: Printer, href: `#/print/${board.id}`, target: "_blank", rel: "noopener noreferrer" },
      { id: "arrange", label: "Arrange automatically", icon: LayoutGrid, disabled: !tools?.canArrange, onAction: () => tools?.arrange() },
      ...(tools?.arranged ? [{ id: "reading-order", label: "Back to reading order", icon: RotateCcw, onAction: () => tools?.reset() }] : []),
    ] : []),
    "separator",
    { id: "archived", label: "Show archived boards", checked: showArchived, onChange: setShowArchived },
    ...(board ? [
      "separator" as const,
      board.archived === true
        ? { id: "restore", label: entry.restoreLabel === "Undo" ? "Undo archive" : "Restore board", icon: ArchiveRestore, disabled: entry.busy, onAction: entry.restore }
        : { id: "archive", label: "Archive", icon: Archive, disabled: entry.busy, onAction: entry.archive },
      { id: "delete", label: "Delete…", icon: Trash2, danger: true, disabled: entry.busy, onAction: entry.askDelete },
    ] : []),
  ];
  const figures = board ? board.items.filter((it) => it.kind !== "job").length : 0;
  const runPanels = board ? board.items.length - figures : 0;
  const edited = board && board.updatedAt && !Number.isNaN(Date.parse(board.updatedAt)) ? formatWhen(board.updatedAt) : null;
  const activeShare = snaps.find((sn) => status(sn) === "Active" && !sn.supersededBy);
  const sharedFact = !snapsLoaded ? null : snaps.length === 0 ? "Not shared yet" : activeShare ? `Shared for review, link valid until ${new Date(activeShare.expiresAt).toLocaleDateString()}` : "Shared before; no link is active now";
  const pickerText = board ? `${board.title}${board.archived ? " (archived)" : ""}` : "No boards yet";

  return (
    <div className={s.root}>
      {/* the page's section heading, so the panel titles (h3) are not orphaned when the explorer and its h2 are hidden at phone width */}
      <h2 className={s.sr}>Boards</h2>
      <div className={s.head}>
      <div ref={toolbarRef} className={s.toolbar}>
        {/* the board's name is the title and the picker: a real select over a sizer that is as wide as the chosen name */}
        <div className={s.picker}>
          <span className={s.sizer} aria-hidden="true">{pickerText}</span>
          <select className={s.select} aria-label="Board" value={id ?? ""} onChange={(e) => setId(Number(e.target.value))}>
            {boards.length === 0 ? <option value="">No boards yet</option> : null}
            {boards.map((b) => <option key={b.id} value={b.id}>{b.title}{b.archived ? " (archived)" : ""}</option>)}
          </select>
          <span className={s.chevron}><Icon icon={ChevronDown} /></span>
        </div>
        <span className={s.grow} />
        {board ? <UndoBar surface="board" iconOnly undoName={undo.undoName} redoName={undo.redoName} busy={undo.busy} onUndo={doUndo} onRedo={doRedo} /> : null}
        {board && hasItems ? (
          <>
            <span className={s.sep} aria-hidden="true" />
            <Button onClick={() => setPresenting(true)}>Present</Button>
            <PushButton kind="board" id={board.id} />
            {/* the form's own submit is the loud one while it is open, so the surface never has two */}
            <Button variant={sharing ? "default" : "primary"} icon={Share2} aria-expanded={sharing} aria-controls="board-share" onClick={() => (sharing ? closeShare() : setSharing(true))}>Share for review</Button>
          </>
        ) : null}
        <Suspense fallback={<IconButton icon={MoreHorizontal} label="More board actions" disabled />}>
          <ActionMenu label="More board actions" entries={menu} />
        </Suspense>
      </div>
      {board ? (
        <p className={s.facts}>
          <span><span className="mono">{figures}</span> {figures === 1 ? "figure" : "figures"}{runPanels > 0 ? <>, <span className="mono">{runPanels}</span> {runPanels === 1 ? "run panel" : "run panels"}</> : null}</span>
          {edited ? <span>Edited {edited}</span> : null}
          {sharedFact ? <span>{sharedFact}</span> : null}
        </p>
      ) : null}
      </div>
      {creating ? (
        <form className={s.newBoard} onSubmit={(e) => { e.preventDefault(); createBoardNow(); }} onKeyDown={(e) => { if (e.key === "Escape") { setCreating(false); setName(""); } }}>
          <Input label="New board" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={!name.trim()}>Create</Button>
          <Button type="button" variant="ghost" onClick={() => { setCreating(false); setName(""); }}>Cancel</Button>
        </form>
      ) : null}
      {entry.notice}
      {entry.error}
      {entry.dialog}
      {offline && board ? <BoardOfflineSheet id={board.id} name={board.title} onClose={() => setOffline(false)} /> : null}
      {err ? <p role="alert" className={s.err}>{err}</p> : null}
      {board && undo.error ? <UndoNotice error={undo.error} onDismiss={() => stack?.clearError()} /> : null}
      {!board ? (
        <div className={s.empty}>
          <p className={s.note}>Create a board, then add figures to it from the viewer (Figure section).</p>
          {creating ? null : <Button onClick={() => setCreating(true)}>New board…</Button>}
        </div>
      ) : null}
      {board && board.items.length === 0 ? <p className={s.note}>This board has no figures. Open a dataset and use “Save as figure”, then add it here.</p> : null}
      {presenting && board ? <Suspense fallback={null}><PresentView board={board} onClose={() => setPresenting(false)} /></Suspense> : null}
      {picked.length === 1 ? <p className={s.note} role="status">Tick a second panel to see what differs between the two.</p> : null}
      {picked.length === 2 ? <BoardCompare a={picked[0]!.figure} b={picked[1]!.figure} {...(onCompare ? { onCompare } : {})} /> : null}
      {board ? (() => {
        const sid = board.items.find((x) => x.kind === "job" && x.job.sweepId != null);
        return sid && sid.kind === "job" && sid.job.sweepId != null ? <SweepGrid sweepId={sid.job.sweepId} refreshKey={board.items.filter((x) => x.kind === "job" && x.job.runId != null).length} /> : null;
      })() : null}
      {board && newer ? <BoardNewerLine board={board} newer={newer} /> : null}
      {board ? <BoardGrid board={board} onBoard={replaceBoard} onChanged={() => void reload(id)} onError={setErr} onTools={setTools} renderCard={(it, i) => {
          const f = it.kind === "job" ? null : it.figure;
          const job = it.kind === "job" ? it.job : null;
          const jobRun = job?.runId != null ? lookup.runs.find((r) => r.id === job.runId) : undefined;
          const out = jobRun ? defaultOutput(jobRun) : undefined;
          const outData = out ? lookup.datasets.find((d) => d.id === out.datasetId) : undefined;
          return (
          <div className={`${s.card} ${job && !(jobRun && outData) ? s.cardJob : ""}`}>
            {f ? <img className={s.img} src={figurePreviewUrl(f.id)} alt={`${f.title}. ${provenanceLine(f.provenance)}`} width={f.width} height={f.height} /> : null}
            {job && jobRun && outData ? <LiveResult key={`${job.id}-${it.position}`} boardId={board.id} position={it.position} job={job} run={jobRun} dataset={outData} onPinned={replaceBoard} /> : null}
            {job && !(jobRun && outData) ? <JobFrame job={job} /> : null}
            <div className={s.meta}>
              {f ? (
                <>
                  <h3 className={s.title}>{f.title}</h3>
                  {f.access && f.access.label !== "none" ? <p className={s.src}><AccessBadge label={f.access.label} /> Made from {(f.access.via ?? []).map((v) => (v.how ? `${v.name} (${v.how})` : v.name)).join("; ")}</p> : null}
                  <p className={s.src}>{provenanceLine(f.provenance)}</p>
                  <NewerNotices notices={newer?.[String(f.id)]} />
                  {f.caption ? <p className={s.cap}>{f.caption}</p> : null}
                  <details className={s.det}>
                    <summary>Where this came from</summary>
                    {f.provenance.run ? <RunLine run={f.provenance.run} /> : null}
                    <ul>{f.provenance.statements.map((t) => <li key={t}>{t}</li>)}</ul>
                    <p className={s.src}>{f.provenance.source.identity}. Revision <span className="mono">{f.revision.slice(0, 12)}</span></p>
                    {f.identity?.redrawnFrom ? <p className={s.src}>Drawn again from its stored description; a redrawing of figure {f.identity.redrawnFrom.figureId} (revision <span className="mono">{f.identity.redrawnFrom.revision.slice(0, 12)}</span>), which is kept as it was.</p> : null}
                  </details>
                </>
              ) : null}
              {job ? (
                <>
                  <h3 className={s.title}>{job.label ? `${job.label} · ` : ""}Run {job.name}</h3>
                  <JobLines job={job} now={now} />
                  {job.state === "completed" && job.runId === null ? <p className={s.cap}>Finished; import its results on the Jobs screen to pin the result.</p> : null}
                  {job.state === "completed" && job.runId !== null && !(jobRun && outData) ? <p className={s.src}>Finished. Loading the result to pin it…</p> : null}
                  {job.state === "failed" || job.state === "cancelled" ? <p className={s.cap}>This run {job.state === "failed" ? "failed" : "was cancelled"}; there is no result to pin. Remove the panel when you no longer need it.</p> : null}
                  {job.state === "unknown" ? <p className={s.cap}>This job is no longer in the catalog. Remove the panel.</p> : null}
                </>
              ) : null}
              <label className={s.noteLabel}>
                Note for the reviewer
                <textarea key={`${it.position}:${it.note}`} className={s.area} rows={2} defaultValue={it.note} maxLength={2000} onBlur={(e) => { if (e.target.value !== it.note) void run(() => setNote(board.id, board, it.position, e.target.value)); }} />
              </label>
              {f ? <Checkbox label="Compare" aria-label={`Compare ${f.title}`} checked={ticked.includes(it.position)} onChange={(e) => tick(it.position, e.target.checked)} /> : null}
              {/* icon buttons, each named and with a tooltip, and one Export menu (PNG, SVG); whatever "Draw again" or "Export SVG" opens takes its own line at the end of the row */}
              <div className={s.acts}>
                {/* once the board has a grid layout the order is what the grid says; the handle moves a panel, "Back to reading order" returns here */}
                {board.items.some((x) => x.layout) ? null : <><IconButton icon={ArrowUp} label="Move up" disabled={i === 0} onClick={() => run(() => moveItem(board.id, board, it.position, -1))} />
                <IconButton icon={ArrowDown} label="Move down" disabled={i === board.items.length - 1} onClick={() => run(() => moveItem(board.id, board, it.position, 1))} />
                <span className={s.sep} aria-hidden="true" /></>}
                {f ? <FigureRedraw compact figure={f} addTo={(figureId) => run(() => addToBoard(board.id, figureId))} /> : null}
                {f ? <ShareFigureButton iconOnly title={f.title} label="Share this figure" getFigure={async () => f} onClosed={() => setSharesKey((k) => k + 1)} /> : null}
                {f ? <PushButton kind="figure" id={f.id} /> : null}
                <span className={s.end}><IconButton icon={Trash2} label="Remove from board" onClick={() => run(() => removeItem(board.id, board, it.position))} /></span>
              </div>
            </div>
          </div>
          );
        }} /> : null}
      {board && board.items.length > 0 && sharing ? (
        <section ref={shareRef} id="board-share" className={s.share} aria-label="Share for review" onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); closeShare(); } }}>
          <h3 className={s.h}>Share for review</h3>
          <p className={s.note}>Sharing freezes the board as it is now. A reviewer sees the frozen pictures, captions, notes and provenance, and can comment. They never receive the data, file paths or any credential.</p>
          <div className={s.shareForm}>
            <Input label="Label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Draft for the group meeting" />
            <label className={s.noteLabel}>
              What should the reviewer look at?
              <textarea className={s.area} rows={2} maxLength={1000} value={question} onChange={(e) => { setQuestion(e.target.value); setPre(null); }} placeholder="e.g. Is the stretch hiding the edge of the structure?" />
            </label>
            {snaps.some((x) => !x.revoked && !x.supersededBy) ? (
              <>
                <Checkbox label="This replaces the previous shared version" checked={replaces} onChange={(e) => setReplaces(e.target.checked)} />
                {replaces ? <Input label="Why it was replaced (the old link will say this)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /> : null}
              </>
            ) : null}
            <Select label="Link valid for" value={hours} onChange={(e) => setHours(e.target.value)}>
              <option value="24">1 day</option>
              <option value="168">7 days</option>
              <option value="336">14 days</option>
              <option value="720">30 days</option>
            </Select>
            <Input label="Review address" value={base} onChange={(e) => setBase(e.target.value)} />
            <Button onClick={() => void run(async () => setPre(await preflight(board.id, question)))}>Check what will be shared</Button>
            <Button variant="primary" onClick={() => void share()}>Freeze and create link</Button>
          </div>
          {refusal ? (
            <div className={s.link} role="alert" aria-label="Labelled data">
              <p className={s.note}><AccessBadge label={refusal.label} /> {refusal.error}</p>
              {refusal.status === 409 ? (
                <div className={s.row}>
                  <Button variant="primary" onClick={() => void share(true)}>I confirm: publish with this data</Button>
                  <Button onClick={() => setRefusal(null)}>Cancel</Button>
                </div>
              ) : <Button onClick={() => setRefusal(null)}>Close</Button>}
            </div>
          ) : null}
          {pre ? (
            <div className={s.link} role="region" aria-label="What the reviewer will see">
              {pre.blocked ? <p className={s.note}>Publishing is blocked in this workspace: a label on this board is one its admin does not allow to be shared.</p> : null}
              {(pre.restricted ?? []).length > 0 ? (
                <ul className={s.comments} aria-label="Labelled figures">
                  {pre.restricted!.map((r) => <li key={`${r.position}-${r.title}`}><AccessBadge label={r.label} /> {r.title} (panel {r.position}), from {r.via.map((v) => v.name).join(", ")}</li>)}
                </ul>
              ) : null}
              <PreflightRound pre={pre} />
              <p className={s.note}>The reviewer will see exactly this and nothing else:</p>
              {pre.warnings.length > 0 ? <ul className={s.comments}>{pre.warnings.map((w) => <li key={w}>{w}</li>)}</ul> : <p className={s.note}>Nothing to flag.</p>}
              <ol className={s.comments}>
                {pre.frozen.items.map((it, n) => it.kind === "job"
                  ? <li key={`job-${n}`}><strong>{it.title}</strong> · a run that is {it.state} now; shown as a placeholder that will not change{it.note ? ` · note: ${it.note}` : ""}</li>
                  : <li key={it.revision}><strong>{it.title}</strong>{it.caption ? ` · ${it.caption}` : ""}{it.note ? ` · note: ${it.note}` : ""}</li>)}
              </ol>
              {pre.frozen.question ? <p className={s.note}>Question: {pre.frozen.question}</p> : null}
            </div>
          ) : null}
          {link ? (
            <div role="status" className={s.link}>
              <p className={s.note}>Shown once. Anyone with this link can read this frozen board; revoke it to end access.</p>
              <input className={s.linkInput} readOnly value={link} aria-label="Review link" onFocus={(e) => e.currentTarget.select()} />
              <Button onClick={() => void navigator.clipboard?.writeText(link)}>Copy link</Button>
            </div>
          ) : null}
          <div className={s.row}>
            <Button variant="ghost" onClick={closeShare}>Close</Button>
          </div>
        </section>
      ) : null}
      {board && snaps.length > 0 ? (
        <section className={s.share} aria-label="Shared snapshots">
          <h3 className={s.h}>Shared snapshots</h3>
          <ul className={s.snaps}>
            {snaps.map((sn) => (
              <li key={sn.id}>
                <span>{sn.round ? `Round ${sn.round}: ` : ""}{sn.label || `Snapshot ${sn.id}`}</span> {sn.access ? <AccessBadge label={sn.access} /> : null} <span className={s.src}>· {sn.items} figures · {sn.comments} comment{sn.comments === 1 ? "" : "s"} · {status(sn)}{sn.supersededBy ? " · replaced by a newer version" : ""} · expires {new Date(sn.expiresAt).toLocaleDateString()}</span>
                {sn.lastActivity && new Date(sn.lastActivity).getTime() > (seenAt[sn.id] ?? readSeen(`snapshot.${sn.id}`)) ? <p className={s.note} role="status"><strong>New since you last looked:</strong> {sn.outcome ? "the reviewer's outcome or " : ""}comments from the reviewer.</p> : null}
                <RoundChangesList sn={sn} />
                <p className={s.note}>{sn.outcome ? `Reviewer: ${OUTCOME_TEXT[sn.outcome]}${sn.outcomeBy ? ` (${sn.outcomeBy})` : ""}${sn.outcomeNote ? ` · ${sn.outcomeNote}` : ""}` : "Not yet reviewed."}</p>
                <div className={s.row}>
                  <Button onClick={() => void Promise.all([snapshotComments(sn.id), listSnapshots(board.id)]).then(([c, list]) => { setComments({ ...comments, [sn.id]: c }); setSnaps(list); setSeenAt({ ...seenAt, [sn.id]: readSeen(`snapshot.${sn.id}`) }); markSeen(`snapshot.${sn.id}`); })}>Comments and outcome</Button>
                  <Button disabled={sn.revoked} onClick={() => run(async () => { await revokeSnapshot(sn.id); setSnaps(await listSnapshots(board.id)); })}>Revoke link</Button>
                </div>
                {comments[sn.id] ? (
                  <div className={s.comments}>
                    {comments[sn.id]!.length === 0 ? <p className={s.note}>No comments yet.</p> : null}
                    {[...new Set(comments[sn.id]!.map((c) => c.figureRevision))].map((rev) => (
                      <Threads
                        key={rev}
                        comments={comments[sn.id]!.filter((c) => c.figureRevision === rev)}
                        isNew={(c) => !c.fromOwner && new Date(c.createdAt).getTime() > (seenAt[sn.id] ?? 0)}
                        onReply={async (parentId, body) => { await ownerReply(sn.id, parentId, body); setComments({ ...comments, [sn.id]: await snapshotComments(sn.id) }); }}
                        onResolve={async (id, resolved) => { await resolveComment(board.id, id, resolved); setComments({ ...comments, [sn.id]: await snapshotComments(sn.id) }); }}
                      />
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <FigureShares refreshKey={sharesKey} />
    </div>
  );
}
