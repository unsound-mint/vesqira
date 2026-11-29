import { Suspense, lazy } from "react";
import { Download } from "lucide-react";
import { IconButton } from "../ui";
import type { ActionMenuEntry } from "../ui/ActionMenu";

// the menu brings React Aria with it, so the row shows a disabled stand-in until it has loaded
const ActionMenu = lazy(() => import("../ui/ActionMenu"));

/**
 * One "Export" menu for a figure's files, so the row of actions has one trigger instead of a PNG and an SVG icon that look alike.
 * PNG is the picture as it was saved (the server sends it as an attachment, provenance included). SVG is the owner's: `onSvg` runs
 * the same check-then-draw as before, and is absent for a figure that has no vector layers.
 */
export function FigureExport({ figureId, onSvg, svgDisabled }: { figureId: number; onSvg?: () => void; svgDisabled?: boolean }) {
  const entries: ActionMenuEntry[] = [
    { id: "png", label: "Export PNG", href: `/api/figures/${figureId}/download` },
    ...(onSvg ? [{ id: "svg", label: "Export SVG", disabled: svgDisabled === true, onAction: onSvg }] : []),
  ];
  return (
    <Suspense fallback={<IconButton icon={Download} label="Export" disabled />}>
      <ActionMenu label="Export" icon={Download} entries={entries} />
    </Suspense>
  );
}
