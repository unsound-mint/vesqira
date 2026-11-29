import { describe, expect, it } from "vitest";
import tokens from "../../../../design/tokens.css?raw";

// The token sheet has a dark block (bare :root) and the light values twice (system preference and explicit data-theme).
function blocks(): Record<"dark" | "light", Record<string, string>> {
  const read = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1]!, m[2]!.trim()]));
  const dark = read(tokens.slice(tokens.indexOf(":root{"), tokens.indexOf("@media")));
  const light = { ...dark, ...read(tokens.slice(tokens.indexOf(':root[data-theme="light"]'), tokens.indexOf(".on-canvas{"))) };
  return { dark, light };
}
// the scope for controls drawn on the image canvas, which is dark in both themes
const onCanvas = () => Object.fromEntries([...tokens.slice(tokens.indexOf(".on-canvas{")).matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1]!, m[2]!.trim()]));

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
// a translucent token, rgba(r,g,b,a), laid over a solid surface, as #rrggbb
const over = (rgba: string, bg: string) => {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  return "#" + [r!, g!, b!].map((c, i) => Math.round(c * a! + rgb(bg)[i]! * 255 * (1 - a!)).toString(16).padStart(2, "0")).join("");
};

const solid = ["--bg-0", "--bg-1", "--bg-2", "--bg-3", "--line", "--line-strong", "--text", "--text-2", "--text-3", "--accent", "--accent-hover", "--accent-ink", "--ok", "--warn", "--err", "--focus", "--field-line", "--nodata-a", "--nodata-b"];

describe.each(["dark", "light"] as const)("%s tokens", (theme) => {
  const t = blocks()[theme];

  // the code editor, the terminal, the no-data hatching and figure export parse these in script and accept only #rrggbb
  it("keeps solid colours as plain hex", () => {
    for (const name of solid) expect(t[name], name).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("keeps every text colour at 4.5:1 on every surface", () => {
    for (const fg of ["--text", "--text-2", "--text-3"]) for (const bg of ["--bg-0", "--bg-1", "--bg-2", "--bg-3"]) {
      expect(contrast(t[fg]!, t[bg]!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(t["--accent-ink"]!, t["--accent"]!)).toBeGreaterThanOrEqual(4.5);
    for (const bg of ["--bg-1", "--bg-2"]) expect(contrast(t["--accent"]!, t[bg]!), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it("draws field edges at 3:1 on the panels fields sit on (WCAG 1.4.11)", () => {
    for (const bg of ["--bg-1", "--bg-2"]) expect(contrast(t["--field-line"]!, t[bg]!), `field-line on ${bg}`).toBeGreaterThanOrEqual(3);
  });

  // a selected list row (--accent-bg) or a hovered quiet control (--fill, --fill-hover) still carries its dates and counts.
  // Muted text is checked over the panels, not over --bg-3, which is itself a raised chip or hover surface: a muted line
  // inside a hovered row inside a chip is not a combination the screens use.
  it("keeps every text colour at 4.5:1 on hover and selection tints", () => {
    for (const tint of ["--fill", "--fill-hover", "--accent-bg"]) for (const bg of ["--bg-0", "--bg-1", "--bg-2", "--bg-3"]) {
      for (const fg of bg === "--bg-3" ? ["--text", "--text-2"] : ["--text", "--text-2", "--text-3"]) {
        expect(contrast(t[fg]!, over(t[tint]!, t[bg]!)), `${fg} on ${tint} over ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps controls on the image canvas legible in this theme too", () => {
    const c = onCanvas();
    for (const fg of ["--text", "--text-2", "--text-3"]) for (const tint of ["--fill", "--fill-hover"]) {
      expect(contrast(c[fg]!, over(c[tint]!, t["--canvas"]!)), `${fg} on ${tint} over the canvas`).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(c["--accent-ink"]!, c["--accent"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c["--focus"]!, t["--canvas"]!)).toBeGreaterThanOrEqual(3);
  });
});
