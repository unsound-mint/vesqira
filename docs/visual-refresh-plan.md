# Visual language refresh: working plan

Temporary. Delete this file when the last slice below merges. Decision: [ADR 0075](adr/0075-visual-language-refresh.md); rules: the private design system document, section "Composition rules".

Heavy runs (`make e2e`, `make shots`, full vitest) go to fedora.local, not the laptop. Each recomposed screen needs before and after captures from `make shots`; the shared "before" is main at 86b38664.

The refresh itself (palette, quiet button, `--field-line`, token test, `make shots`, board toolbar, viewer header row, inspector, contrast fix) merged in #196.

## Remaining slices

Screen slices own disjoint files and can run in parallel. The two cross-cutting slices touch every module and run alone, after the screen slices merge.

| # | Slice | Files | State |
|---|---|---|---|
| 1 | Viewer: orientation inspector gets one label column for both stats groups, one Basis per section, help text without truncation; the compare overlay row loses its card; the compare picker reads correctly at phone width ("Compare with" stays the accessible name); "Channel not flagged" is said once, as plain text in the inspector | `viewer/OrientationPanels*`, `viewer/CompareInspector*`, `viewer/CompareBar*` | open |
| 2 | Board: one left edge for title, hint and card, no card border, thumbnail about half the width, share form opens from the header Share button, PNG and SVG export in one Export menu on `ui/ActionMenu` | `boards/*` | open |
| 3 | Reviewer page and start screen: one title, frozen and valid-until chips, name asked on first comment, no card around the framed figure, reading-scale meta line; start screen drops the borders on the Recent and Open boxes and keeps one filled "Open folder" | `review/*`, `projects/OpenProject*` | open |
| 4 | Reports menus: `reports/PageMenu` and `reports/InsertMenu` move onto `ui/ActionMenu`, old menu code deleted | `reports/*Menu*`, `ui/ActionMenu*` | open |
| 5 | Shared text-area primitive replacing the duplicated `.area` rules | about 25 files | after 1-4 |
| 6 | Badge rule: counts as plain mono text, tints only for state | `reports/`, `boards/Threads`, `ui/AccessBadge` | after 1-4 |
| 7 | After captures, design review against the before set, plan deleted | | after 5-6 |
