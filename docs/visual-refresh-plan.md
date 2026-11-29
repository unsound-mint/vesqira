# Visual language refresh: working plan

Temporary. Delete this file when the last slice merges. Decision: [ADR 0075](adr/0075-visual-language-refresh.md); rules: `docs/design/design-system.md` (private, main checkout), section "Composition rules".

Branch `design/visual-language`. Heavy runs (`make e2e`, `make shots`, full vitest) go to fedora.local, not the laptop.

| Slice | State |
|---|---|
| Foundation: tokens, quiet default button, `--field-line`, token test, ADR 0075 | done |
| `make shots` capture tool | done |
| Board: one toolbar (picker as title, icon undo/redo, Present, Share primary, overflow menu), `ui/ActionMenu`, figure panel actions | merged into the branch |
| Viewer header row (tabs, compare picker, undo/redo icons) and inspector (help text quiet, label column), chevron disclosures, status bar and rail fixes | merged into the branch |
| Contrast fix (muted text on tints, `.on-canvas` for the present view) | merged into the branch |
| Before/after captures, e2e on fedora, design review, PR | in progress |

Follow-ups after the PR: shared text-area primitive (about ten duplicated `.area` rules); move `reports/PageMenu` and `reports/InsertMenu` onto `ui/ActionMenu`; reviewer page header (title, frozen and valid-until chips, name asked on first comment); badge rule (counts as plain mono text).
