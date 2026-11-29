import { lazy, Suspense } from "react";
import { Activity, Image } from "lucide-react";
import type { Figure } from "../api/boards";
import type { Run } from "../api/runs";
import { Icon } from "../ui";

// React Aria comes with the picker, so it loads when the report footer is first shown, not with the shell.
const Picker = lazy(() => import("../ui/Picker"));

/** Insert a pinned figure or a run as a part of its own, picked from what exists (never typed blind). */
export function InsertMenu({ figures, runs, onInsert }: { figures: Figure[]; runs: Run[]; onInsert: (markdown: string) => void }) {
  // until the picker has loaded the triggers are disabled placeholders with the same names, so the footer does not shift
  const placeholder = (
    <>
      <button type="button" disabled><Icon icon={Image} />Figure</button>
      <button type="button" disabled><Icon icon={Activity} />Run</button>
    </>
  );
  return (
    <Suspense fallback={placeholder}>
      <Picker
        label="Figure"
        icon={Image}
        items={figures.map((f) => ({ id: f.revision, label: f.title, ...(f.provenance?.source.name ? { detail: f.provenance.source.name } : {}) }))}
        onChoose={(id) => onInsert(`![[figure:${id}]]`)}
        emptyText="No pinned figures yet. Save one from the viewer."
        searchPlaceholder="Search figures"
      />
      <Picker
        label="Run"
        icon={Activity}
        items={runs.map((r) => ({ id: String(r.id), label: r.name, detail: r.kind.toUpperCase() }))}
        onChoose={(id) => onInsert(`[[run:${id}]]`)}
        emptyText="No runs yet. Import one in the explorer."
        searchPlaceholder="Search runs"
      />
    </Suspense>
  );
}
