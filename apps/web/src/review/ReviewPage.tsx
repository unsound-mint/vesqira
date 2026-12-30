import { useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { History, Info, MessageCircleQuestion, Replace } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AccessBadge, Button, ErrorReference, Icon, Input, TextArea, formatWhen } from "../ui";
import { ApiError } from "../api/http";
import { tierLine } from "../api/tier";
import { RunLine } from "../boards/RunLine";
import { addReviewComment, getReview, OUTCOME_TEXT, reviewPreviewUrl, setOutcome } from "../api/boards";
import type { OutcomeValue } from "../api/boards";
import type { Anchor, Comment, Review } from "../api/boards";
import { Threads, threadNumbers } from "../boards/Threads";
import { placed } from "../boards/layout";
import type { Rect } from "../boards/layout";
import { AnchorImage } from "./AnchorImage";
import { CarriedThreads, ChangedSince, FigureRound } from "./Rounds";
import { WhatDiffers } from "./WhatDiffers";
import { markSeen, readName, readSeen, saveName } from "../boards/seen";
import s from "./ReviewPage.module.css";

type Problem = { text: string; id?: string };
const problem = (e: unknown, fallback: string): Problem => ({ text: e instanceof Error ? e.message : fallback, id: e instanceof ApiError ? e.requestId : undefined });
const place = (r: Rect): CSSProperties => ({ "--col": `${r.x + 1} / span ${r.w}`, "--rows": `${r.y + 1} / span ${r.h}` } as CSSProperties);
const Shown = ({ p }: { p: Problem }) => <>{p.text}{p.id ? <> <ErrorReference id={p.id} /></> : null}</>;

/** A statement to the reader, set as text with a leading icon and a bold lead word, not as a filled box (composition rule 2). */
function Callout({ icon, lead, role, tone, children }: { icon: LucideIcon; lead?: string; role?: "note" | "status"; tone?: "warn"; children: ReactNode }) {
  return (
    <p role={role} className={s.callout} data-tone={tone}>
      <span className={s.glyph}><Icon icon={icon} /></span>
      <span>{lead ? <strong>{lead}</strong> : null}{lead ? " " : null}{children}</span>
    </p>
  );
}

/** The reviewer's name is asked when they first write something, not up front. Once it is known the field gives way to a
 * "Posting as" line with a way to change it. */
function Identity({ name, asking, onName, onChange, verb }: { name: string; asking: boolean; onName: (v: string) => void; onChange: () => void; verb: string }) {
  if (asking) return <div className={s.who}><Input label="Your name (shown with your comments)" value={name} onChange={(e) => onName(e.target.value)} maxLength={80} autoComplete="name" /></div>;
  return <p className={s.note}>{verb} as <strong>{name.trim()}</strong> · <button type="button" className={s.link} onClick={onChange}>Change name</button></p>;
}

/** What a supervisor sees: a frozen board of published previews with provenance, and a way to comment. No data, no paths. */
export function ReviewPage({ token }: { token: string }) {
  const [rv, setRv] = useState<Review | null>(null);
  const [err, setErr] = useState<Problem | null>(null);
  const [author, setAuthor] = useState(readName);
  const [asking, setAsking] = useState(() => readName().trim() === ""); // no name remembered in this browser yet: ask at the first comment
  const [since] = useState(() => readSeen(`review.${token.slice(0, 16)}`)); // when this reviewer last opened this link
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Problem | null>(null);
  const [verdict, setVerdict] = useState<OutcomeValue>("commented");
  const [verdictNote, setVerdictNote] = useState("");
  const [verdictTouched, setVerdictTouched] = useState(false); // the name is asked once the reviewer starts on the outcome
  const [marking, setMarking] = useState<string | null>(null); // the figure revision being marked
  const [draftAnchors, setDraftAnchor] = useState<Record<string, Anchor | null>>({});

  useEffect(() => {
    getReview(token).then((r) => { setRv(r); markSeen(`review.${token.slice(0, 16)}`); }).catch((e: unknown) => setErr(problem(e, "Could not load the review.")));
  }, [token]);

  /** The name is remembered once something has gone out under it, so a half-typed name is never stored. */
  function remember() {
    saveName(author.trim());
    setAsking(false);
  }

  async function send(rev: string) {
    const body = (drafts[rev] ?? "").trim();
    if (!body || !author.trim()) return;
    try {
      const anchor = draftAnchors[rev];
      const c = await addReviewComment(token, { figureRevision: rev, author: author.trim(), body, ...(anchor ? { anchor } : {}) });
      setRv((cur) => (cur ? { ...cur, comments: [...cur.comments, c] } : cur));
      remember();
      setDrafts({ ...drafts, [rev]: "" });
      setDraftAnchor({ ...draftAnchors, [rev]: null });
      setMarking(null);
      setMsg(null);
    } catch (e) {
      setMsg(problem(e, "Could not send the comment."));
    }
  }

  async function reply(parentId: number, body: string) {
    const c = await addReviewComment(token, { parentId, author: author.trim(), body });
    setRv((cur) => (cur ? { ...cur, comments: [...cur.comments, c] } : cur));
    remember();
  }

  async function sendOutcome() {
    if (!author.trim()) {
      setVerdictTouched(true);
      setMsg({ text: "Add your name, then send the outcome." });
      return;
    }
    try {
      const o = await setOutcome(token, { outcome: verdict, note: verdictNote.trim(), author: author.trim() });
      setRv((cur) => (cur ? { ...cur, outcome: o } : cur));
      remember();
      setMsg(null);
    } catch (e) {
      setMsg(problem(e, "Could not send your outcome."));
    }
  }

  if (err) return <main className={s.page}><p role="alert" className={s.err}><Shown p={err} /></p></main>;
  if (!rv) return <main className={s.page}><p className={s.note}>Loading the review…</p></main>;
  const snap = rv.snapshot;
  const byFigure = (rev: string): Comment[] => rv.comments.filter((c) => c.figureRevision === rev);
  const round = snap.round;
  const delta = round?.since; // the comparison with the round before: present from round 2 of a board on
  const changeOf = (it: (typeof snap.items)[number]) => delta?.items[snap.items.indexOf(it)];

  return (
    <main className={s.page}>
      <header className={s.head}>
        <h1 className={s.h1}>{snap.boardTitle}</h1>
        <p className={s.meta}>
          {[snap.label, `Frozen ${formatWhen(snap.createdAt)}`, `Valid until ${new Date(snap.expiresAt).toLocaleDateString(undefined, { dateStyle: "medium" })}`].filter(Boolean).join(" · ")}
        </p>
        <p className={s.note}>You see published previews only: not the data, file paths or any credential.</p>
        {snap.access ? (
          <p role="note" className={s.access}>
            <AccessBadge label={snap.access} /> The author marked the data shown here as {snap.access === "unreleased" ? "unreleased" : "for the collaboration only"}. Do not share or cite what you see here outside that agreement.
          </p>
        ) : null}
      </header>
      {since > 0 && rv.comments.some((c) => c.fromOwner && new Date(c.createdAt).getTime() > since) ? <Callout icon={History} role="status" lead="Since your last visit:">the author has replied. New replies are marked.</Callout> : null}
      {rv.superseded ? <Callout icon={Replace} role="status" tone="warn" lead="The author has replaced this version.">{rv.superseded.reason} Ask for the new link; this one stays readable.</Callout> : null}
      {round && delta ? <ChangedSince round={round.number} since={delta} previous={rv.previous} /> : null}
      {snap.question ? <Callout icon={MessageCircleQuestion} lead="What the author asks you to look at:">{snap.question}</Callout> : null}
      <WhatDiffers items={snap.items} />
      {msg ? <p role="alert" className={s.err}><Shown p={msg} /></p> : null}
      {/* the author's saved layout, read-only: the same columns and reading order; rows size to their content here */}
      <div className={s.board} data-arranged={snap.items.some((x) => x.layout) || undefined}>
      {placed(snap.items).map(({ item: it, rect }, n) => it.kind === "job" ? (
        <article key={`job-${n}`} className={s.fig} style={place(rect)} aria-label={`Run ${it.title}`}>
          <h2 className={s.h2}>Run {it.title}</h2>
          <Callout icon={Info}>Run {it.title}: {it.state} when this snapshot was published ({new Date(it.at).toLocaleString()}). Its result was not on the board then and this page will not change.</Callout>
          {it.note ? <Callout icon={Info} lead="Note from the author:">{it.note}</Callout> : null}
        </article>
      ) : (
        <article key={it.revision} className={s.fig} style={place(rect)}>
          {/* a figure shared on its own has its title as the page heading already: keep the heading for structure, not on screen */}
          <h2 className={snap.items.length === 1 && it.title === snap.boardTitle ? s.sr : s.h2}>{it.title}</h2>
          {it.access ? <p className={s.note}><AccessBadge label={it.access} /></p> : null}
          {round && delta && changeOf(it) ? <FigureRound change={changeOf(it)!} previous={rv.previous} pictureUrl={(sha) => reviewPreviewUrl(token, sha)} round={round.number} /> : null}
          <AnchorImage
            src={reviewPreviewUrl(token, it.previewSha)}
            alt={`${it.title}. ${it.provenance.source.name}`}
            width={it.width}
            height={it.height}
            marks={[...threadNumbers(byFigure(it.revision))].flatMap(([id, n]) => { const c = byFigure(it.revision).find((x) => x.id === id); return c?.anchor ? [{ n, anchor: c.anchor }] : []; })}
            draft={draftAnchors[it.revision] ?? null}
            marking={marking === it.revision}
            onDraft={(a) => setDraftAnchor({ ...draftAnchors, [it.revision]: a })}
          />
          {it.caption ? <p className={s.cap}>{it.caption}</p> : null}
          {it.note ? <Callout icon={Info} lead="Note from the author:">{it.note}</Callout> : null}
          <details className={s.det} open={it.provenance.sky ? true : undefined}>
            <summary>Where this came from and what it does not show</summary>
            {it.provenance.run ? <RunLine run={it.provenance.run} /> : null}
            <ul>
              <li>{it.provenance.runPlot || it.provenance.sky ? "Source" : "File"}: <span className="mono">{it.provenance.source.name}</span> ({it.provenance.source.identity}).</li>
              {it.provenance.interpretation ? <li>Interpretation declared by {it.provenance.interpretation.declaredBy}: {it.provenance.interpretation.kind}, unit {it.provenance.interpretation.unit}.</li> : null}
              {(it.provenance.tiers ?? []).map((t) => <li key={t.what} data-tier={t.tier}>{tierLine(t)}</li>)}
              {it.provenance.statements.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </details>
          <CarriedThreads comments={(delta?.carried ?? []).filter((c) => c.figureRevision === it.revision)} title={it.title} />
          <section aria-label={`Comments on ${it.title}`} className={s.comments}>
            <Threads comments={byFigure(it.revision)} onReply={reply} replyIdentity={{ ready: author.trim() !== "", field: <Identity name={author} asking={asking} onName={setAuthor} onChange={() => setAsking(true)} verb="Posting" /> }} isNew={(c) => c.fromOwner && since > 0 && new Date(c.createdAt).getTime() > since} />
            <TextArea label="Comment" rows={3} maxLength={4000} value={drafts[it.revision] ?? ""} onChange={(e) => setDrafts({ ...drafts, [it.revision]: e.target.value })} />
            {(drafts[it.revision] ?? "").trim() ? <Identity name={author} asking={asking} onName={setAuthor} onChange={() => setAsking(true)} verb="Posting" /> : null}
            <div className={s.row}>
              <Button onClick={() => setMarking(marking === it.revision ? null : it.revision)}>{marking === it.revision ? "Done marking" : "Mark a place on the picture"}</Button>
              {draftAnchors[it.revision] ? <Button onClick={() => setDraftAnchor({ ...draftAnchors, [it.revision]: null })}>Clear the mark</Button> : null}
              <Button onClick={() => send(it.revision)} disabled={!(drafts[it.revision] ?? "").trim() || !author.trim()}>Send comment</Button>
            </div>
            {draftAnchors[it.revision] ? <p className={s.note}>The comment will point at the marked place on the picture. It marks the picture as drawn, not a sky position.</p> : null}
          </section>
        </article>
      ))}
      </div>
      <section className={s.outcome} aria-label="Your outcome">
        <h2 className={s.h2}>Your outcome for this version</h2>
        <p className={s.note}>This says what you thought of the review itself. It is not an assessment of any run: the author keeps that separately.{rv.outcome?.value ? ` Currently: ${OUTCOME_TEXT[rv.outcome.value]}.` : " Not sent yet."}</p>
        <div className={s.row} role="radiogroup" aria-label="Outcome">
          {(Object.keys(OUTCOME_TEXT) as OutcomeValue[]).map((v) => (
            <label key={v} className={s.note}><input type="radio" name="outcome" checked={verdict === v} onChange={() => { setVerdict(v); setVerdictTouched(true); }} /> {OUTCOME_TEXT[v]}</label>
          ))}
        </div>
        <TextArea label="Note (optional)" rows={2} maxLength={1000} value={verdictNote} onChange={(e) => { setVerdictNote(e.target.value); setVerdictTouched(true); }} />
        {verdictTouched ? <Identity name={author} asking={asking} onName={setAuthor} onChange={() => setAsking(true)} verb="Sending" /> : null}
        <div className={s.row}><Button onClick={sendOutcome}>Send outcome</Button></div>
      </section>
    </main>
  );
}
