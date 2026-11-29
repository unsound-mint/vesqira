import { expect, openShareForm, test } from "../fixtures";
import type { Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Visual capture for design review: not a test of behavior. It walks the key screens on the generated fixtures and writes one PNG per
// screen, theme and viewport to e2e/test-results/capture/<label>/<screen>-<theme>-<w>x<h>.png, so a design change gets a before and an
// after that anyone can regenerate (`make shots LABEL=before`). Skipped unless VESQIRA_CAPTURE names the label, so `make e2e` and CI never run it.

const label = process.env.VESQIRA_CAPTURE ?? "";
test.skip(!label, "set VESQIRA_CAPTURE=<label> (or run make shots LABEL=<label>) to capture screens");
if (label && !/^[\w.-]+$/.test(label)) throw new Error(`VESQIRA_CAPTURE must be a plain folder name, got ${JSON.stringify(label)}`);

const here = path.dirname(fileURLToPath(import.meta.url));
const data = path.resolve(here, "../.run/data");
const outDir = path.resolve(here, "../test-results/capture", label);
const VIEWPORTS = [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 390, height: 844 }];
const THEMES = ["dark", "light"] as const;
const DESKTOP = VIEWPORTS[0]!;
const inspector = (page: Page) => page.getByRole("complementary", { name: "Inspector" });

/** Waits until nothing on the page is still changing: fonts loaded, every image decoded, every canvas drawn, and the layout of
 *  canvases and images unchanged for several frames (a resize redraws the plane at its new size). */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0) && [...document.querySelectorAll("canvas")].every((c) => c.width > 0));
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = "";
        let same = 0;
        const tick = () => {
          const sig = [...document.querySelectorAll("canvas, img")]
            .map((e) => {
              const r = e.getBoundingClientRect();
              return [r.x, r.y, r.width, r.height, e instanceof HTMLCanvasElement ? e.width : 0].map(Math.round).join(",");
            })
            .join("|");
          same = sig === last ? same + 1 : 0;
          last = sig;
          if (same >= 6) resolve();
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

/** One screen in both themes at the three sizes. `ready` re-checks what the screen must show after a resize or theme change. */
async function shoot(page: Page, screen: string, ready: () => Promise<void> = async () => {}, done: () => Promise<void> = async () => {}) {
  mkdirSync(outDir, { recursive: true });
  const panels = await openPanels(page);
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    for (const scheme of THEMES) {
      await page.emulateMedia({ colorScheme: scheme });
      await ready();
      await settle(page);
      await page.screenshot({ path: path.join(outDir, `${screen}-${scheme}-${vp.width}x${vp.height}.png`) });
    }
  }
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ colorScheme: "dark" });
  await done(); // an open popover makes the rest of the page inert, so it closes before the panels are reopened
  await reopenPanels(page, panels);
}

// The app closes the explorer and inspector when the screen narrows (they become overlays) and does not reopen them on widening,
// so a screen that started with them open gets them back before the walk-through goes on.
const PANEL_TOGGLES = ["Toggle explorer", "Toggle inspector"];
const toggle = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first();
async function openPanels(page: Page) {
  const open: string[] = [];
  for (const name of PANEL_TOGGLES) if ((await toggle(page, name).count()) && (await toggle(page, name).getAttribute("aria-pressed")) === "true") open.push(name);
  return open;
}
async function reopenPanels(page: Page, names: string[]) {
  for (const name of names) {
    if ((await toggle(page, name).getAttribute("aria-pressed")) !== "true") await toggle(page, name).click();
    await expect(toggle(page, name)).toHaveAttribute("aria-pressed", "true");
  }
}

async function register(page: Page, file: string) {
  await page.getByLabel("Register a FITS file").fill(path.join(data, file));
  await page.getByRole("button", { name: "Register", exact: true }).click();
  const row = page.getByRole("button", { name: new RegExp(`^${file.replace(".", "\\.")}`) });
  // identical bytes under another name are offered as a location of the same dataset (ADR 0053); these fixtures want separate datasets
  const offer = page.getByRole("status", { name: "A dataset already holds this content" });
  await expect(row.or(offer)).toBeVisible();
  if (await offer.isVisible()) await offer.getByRole("button", { name: "Register as a separate dataset" }).click();
  await expect(row).toBeVisible();
  await expect(page.getByLabel("Register a FITS file")).toHaveValue("");
}

async function open(page: Page, file: string) {
  await page.getByRole("button", { name: new RegExp(`^${file.replace(".", "\\.")}`) }).click();
  await expect(page.locator('canvas[aria-label*="pixels"]').first()).toBeVisible();
}

async function toChannel(page: Page, channel: number) {
  await page.getByRole("slider", { name: "Channel" }).focus();
  await page.keyboard.press("Home");
  for (let i = 1; i < channel; i++) await page.keyboard.press("ArrowRight");
  await expect(page.locator(`canvas[aria-label^="Channel ${channel} of 64"]`)).toBeVisible();
}

test("capture the key screens in both themes at three sizes", async ({ page, browser }) => {
  test.setTimeout(900_000);
  await page.goto("/");

  // 1. start: nothing registered, no project open
  await expect(page.getByLabel("Register a FITS file")).toBeVisible();
  await shoot(page, "01-start");

  // 2. viewer: the H I cube at the channel that holds the synthetic source (channel 41, 8 km/s)
  await register(page, "hi_cube.fits");
  await open(page, "hi_cube.fits");
  await toChannel(page, 41);
  await shoot(page, "02-viewer", () => expect(page.locator('canvas[aria-label^="Channel 41 of 64"]')).toBeVisible());

  // 3. axial orientation map with its reliability map
  await register(page, "vgt_psi_deg.fits");
  await register(page, "vgt_reliability.fits");
  await open(page, "vgt_psi_deg.fits");
  await inspector(page).getByLabel("Treat this map as").selectOption("axial");
  await inspector(page).getByLabel("Angle unit (required)").selectOption("deg");
  await inspector(page).getByLabel("Reliability map (optional)").selectOption({ label: "vgt_reliability.fits" });
  await inspector(page).getByRole("button", { name: "Declare axial" }).click();
  await expect(inspector(page).getByText(/Declared by you as axial orientation in degrees/)).toBeVisible();
  // the orientation statistics are computed by the worker after the declaration; shoot them, not the "Computing…" placeholder
  const orientationReady = async () => {
    await expect(page.locator('canvas[aria-label*="pixels"]').first()).toBeVisible();
    await expect(inspector(page).getByText("Computing…")).toHaveCount(0);
  };
  await orientationReady();
  await shoot(page, "03-orientation", orientationReady);

  // 4. compare two maps on different grids (not linked, nothing resampled)
  await register(page, "hi_cube_coarser.fits");
  await open(page, "hi_cube.fits");
  await toChannel(page, 41);
  await page.getByLabel("Compare with").selectOption({ label: "hi_cube_coarser.fits" });
  await expect(page.getByText(/not linked, nothing is resampled/)).toBeVisible();
  await expect(page.locator('canvas[aria-label*="pixels"]')).toHaveCount(2);
  await shoot(page, "04-compare", () => expect(page.locator('canvas[aria-label*="pixels"]')).toHaveCount(2));
  await page.getByLabel("Compare with").selectOption("");

  // 5. a board with a figure that keeps its source
  await toChannel(page, 41);
  const section = page.getByRole("button", { name: "Figure", exact: true });
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await inspector(page).getByLabel("Title").first().fill("H I peak at 8 km/s");
  await inspector(page).getByRole("button", { name: "Save as figure" }).click();
  await expect(inspector(page).getByText(/Saved: “H I peak at 8 km\/s”/)).toBeVisible();
  await inspector(page).getByLabel("New board name").fill("Capture board");
  await inspector(page).getByRole("button", { name: "Add to board" }).click();
  await expect(inspector(page).getByText("Added to the board.")).toBeVisible();
  await page.getByRole("button", { name: "Boards", exact: true }).click();
  await expect(page.getByRole("heading", { name: "H I peak at 8 km/s" })).toBeVisible();
  await shoot(page, "05-board", () => expect(page.getByRole("heading", { name: "H I peak at 8 km/s" })).toBeVisible());

  // 6. the reviewer's page of the frozen board, in a context of its own like a supervisor's browser
  await openShareForm(page);
  await page.getByLabel("Label", { exact: true }).fill("Capture round");
  await page.getByRole("button", { name: "Freeze and create link" }).click();
  const link = await page.getByLabel("Review link").inputValue();
  const reviewer = await browser.newContext({ viewport: DESKTOP });
  try {
    const rp = await reviewer.newPage();
    await rp.goto(link);
    await expect(rp.getByRole("heading", { name: "Capture board", level: 1 })).toBeVisible();
    await shoot(rp, "06-reviewer", () => expect(rp.getByRole("heading", { name: "Capture board", level: 1 })).toBeVisible());
  } finally {
    await reviewer.close();
  }

  // 7. reports, nothing written yet
  await page.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("button", { name: "New report" }).first()).toBeVisible();
  await shoot(page, "07-reports-empty", () => expect(page.getByRole("button", { name: "New report" }).first()).toBeVisible());

  // 8. a report with the figure picker open (a resize may close the popover, so each shot reopens it)
  await page.getByRole("button", { name: "New report" }).first().click();
  const pickerOpen = async () => {
    const search = page.getByRole("searchbox", { name: "Search figures" }); // the reports list has a search box of its own
    if (await search.count()) return;
    await page.getByRole("button", { name: "Figure", exact: true }).last().click();
    await expect(search).toBeVisible({ timeout: 8000 });
  };
  await shoot(page, "08-reports-picker", pickerOpen, async () => {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("searchbox", { name: "Search figures" })).toHaveCount(0);
  });
});
