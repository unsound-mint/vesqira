import { describe, expect, it } from "vitest";
import tokens from "../../../../design/tokens.css?raw";

// The token sheet has a dark block (bare :root) and the light values twice (system preference and explicit data-theme).
function blocks(): Record<"dark" | "light", Record<string, string>> {
  const read = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1]!, m[2]!.trim()]));
  const dark = read(tokens.slice(tokens.indexOf(":root{"), tokens.indexOf("@media")));
  const light = { ...dark, ...read(tokens.slice(tokens.indexOf(':root[data-theme="light"]'))) };
  return { dark, light };
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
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
});
