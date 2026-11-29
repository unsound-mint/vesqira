# ADR 0075: Visual language refresh (amends ADR 0005)

- Status: accepted (approved by the owner, 2026-11-29)
- Date: 2026-11-29

## Context
A review of the running app (demo fixtures, 1440×900, both themes) and an independent design review (24/40, no blocking issue) found that screens read as dated and generic although the layout, scale and fonts of ADR 0005 hold up. The causes were in the components, not the layout:

- every action was a grey bordered button at one weight, so a board showed eight equal boxes stacked in rows;
- helper paragraphs had the size and colour of the data they explain;
- tinted badges carried four meanings (counts, progress, warnings, state);
- the blue slate greys and saturated cyan were the common dark-theme default of the period, and the image, which carries the real colour, competed with the chrome;
- text-field, select and checkbox edges were 1.55:1 (dark) and 1.71:1 (light) against their panels, under the 3:1 of WCAG 2.2 SC 1.4.11.

A colour swap injected into the live app made it calmer but left the composition as it was; a redrawn board header showed that hierarchy, not colour, is most of the gap.

## Decision
- **Palette.** Greys move to near-neutral (OKLCH hue 255, chroma ≤ 0.01) and the accent to a softer sky blue (OKLCH 0.80/0.105/225 dark, 0.50/0.11/228 light). Values are stored as `#rrggbb` because the editor, terminal, no-data hatching and figure export parse them in script. The canvas, the no-data hatch and the overlay inks do not change, so saved figures and colormaps keep their meaning.
- **New tokens.** `--field-line` (the edge of a field, select, checkbox or switch, 3:1 on the panels they sit on) and `--fill` / `--fill-hover` (quiet button and hover fill). An `.on-canvas` scope gives controls drawn on the image canvas (presenting) the dark chrome values in both themes, since the canvas is dark in both.
- **Default button** is a quiet fill without an outline. Primary keeps the accent fill; ghost stays transparent; danger is unchanged.
- **Section headings** use weight 500. Weight 600 is kept for the app name.
- **Six rules** in the design system document (private, section "Composition rules") govern screen composition (one loud thing per surface, hierarchy without boxes, data mono and help quiet, labels beside values in tool panels, colour only for state, the canvas as the only intentionally dark surface). Screens are recomposed to them one at a time; each needs before and after captures from `make shots`.

## Alternatives
- **Colour only** (no recomposition): cheapest; tested live and found to leave the 2010 composition in place.
- **Rules only** (keep slate and cyan): keeps the generic default look and does not fix field contrast.
- **Thin-bordered secondary buttons:** lighter than before but keeps the outlined-box look across the app.
- **OKLCH values in the token file:** cleaner to read, but the script consumers would silently fall back to library defaults.

## Consequences
- Every screen changes colour at once; the layout changes land screen by screen.
- Disabled default buttons are a faint fill with dimmed text; they are told apart from enabled ones by text colour, not by an outline.
- Duplicated text-area styles across modules (`.area` in about ten files) now share the field edge but remain duplicates; a shared text-area primitive is a follow-up.

## Validation
`apps/web/src/ui/tokens.test.ts` checks, in both themes, that solid tokens are plain hex, every text colour is at least 4.5:1 on every surface, the accent is 4.5:1 on panels and under its ink, field edges are 3:1 on the panels fields sit on, text stays 4.5:1 on hover and selection tints, and the `.on-canvas` controls stay legible on the canvas. Rendered screens are checked with `make shots` captures, axe in `make e2e`, and the visual review manifest.

## Rollback / Migration
Revert the token values and the component rules; no data or schema is involved. Figures saved before or after keep their recorded canvas and no-data colours.
