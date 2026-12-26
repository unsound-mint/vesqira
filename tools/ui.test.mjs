import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const ui = "apps/web/src/ui";

function run(args, base = root) {
  return spawnSync(process.execPath, [join(base, "tools/ui.mjs"), ...args], { encoding: "utf8", cwd: tmpdir() });
}

function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), "vesqira-ui-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  for (const path of [
    "tools/ui.mjs", ui, "design/tokens.css", "apps/web/src/examples/Examples.tsx",
    ...["Explorer", "RunsList", "DeleteDialog"].map((name) => "apps/web/src/catalog/" + name + ".tsx"),
  ]) {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    cpSync(join(root, path), join(base, path), { recursive: true });
  }
  return base;
}

test("list finds multiple exports from one file and non-barrel widgets", () => {
  const result = run(["list"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^Button\tbarrel\tapps\/web\/src\/ui\/Button\.tsx$/m);
  assert.match(result.stdout, /^IconButton\tbarrel\tapps\/web\/src\/ui\/Button\.tsx$/m);
  assert.match(result.stdout, /^Modal\tdirect\tapps\/web\/src\/ui\/Modal\.tsx$/m);
  assert.match(result.stdout, /^ActionMenu\tdirect\tapps\/web\/src\/ui\/ActionMenu\.tsx$/m);
  assert.doesNotMatch(result.stdout, /formatDuration|PICKER_LIMIT|\.test\.tsx/);
});

test("component returns exact source and real JSX locations", () => {
  const result = run(["component", "Checkbox"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /apps\/web\/src\/examples\/Examples\.tsx:\d+/);
  assert.match(result.stdout, /Styles: apps\/web\/src\/ui\/Controls\.module\.css/);
  const source = readFileSync(join(root, ui, "Controls.tsx"), "utf8").trimEnd();
  assert.ok(result.stdout.includes(source));
  const modal = run(["component", "Modal"]);
  assert.equal(modal.status, 0, modal.stderr);
  assert.match(modal.stdout, /apps\/web\/src\/catalog\/DeleteDialog\.tsx:\d+/);
});

test("template lists compositions and locates the real building blocks", () => {
  const listed = run(["template"]);
  assert.equal(listed.status, 0, listed.stderr);
  for (const name of ["catalog-filter", "section-form", "confirmation"]) assert.ok(listed.stdout.includes(name));
  const result = run(["template", "catalog-filter"]);
  assert.equal(result.status, 0, result.stderr);
  for (const name of ["FilterBox", "VirtualList", "TreeRow"]) assert.match(result.stdout, new RegExp(name + ":"));
  assert.match(result.stdout, /Explorer\.tsx:\d+/);
  assert.match(result.stdout, /RunsList\.tsx:\d+/);
  const confirmation = run(["template", "confirmation"]);
  assert.equal(confirmation.status, 0, confirmation.stderr);
  assert.match(confirmation.stdout, /ModalActions:.*DeleteDialog\.tsx:\d+/);
  assert.doesNotMatch(confirmation.stdout, /deleteEntry\(/);
});

test("doctor verifies real catalog references and rejects a missing example or export", (t) => {
  const good = run(["doctor"]);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /^OK:/);
  const base = fixture(t);
  const controls = join(base, ui, "Controls.tsx");
  const source = readFileSync(controls, "utf8");
  writeFileSync(controls, source.replace("export function Checkbox", "function Checkbox"));
  const missingExport = run(["doctor"], base);
  assert.notEqual(missingExport.status, 0);
  assert.match(missingExport.stderr, /unknown component Checkbox/);
  writeFileSync(controls, source);
  rmSync(join(base, "apps/web/src/catalog/DeleteDialog.tsx"));
  const missingExample = run(["doctor"], base);
  assert.notEqual(missingExample.status, 0);
  assert.match(missingExample.stderr, /Cannot read .*DeleteDialog\.tsx/);
});

test("new exports appear without a manually maintained component list", (t) => {
  const base = fixture(t);
  writeFileSync(join(base, ui, "FuturePanel.tsx"), "export function FuturePanel() { return <div />; }\n");
  const result = run(["list"], base);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^FuturePanel\tdirect\tapps\/web\/src\/ui\/FuturePanel\.tsx$/m);
});

test("unknown names and invalid invocations fail with a next step", () => {
  for (const [args, error] of [
    [["component", "DoesNotExist"], /Unknown component .*Run list/],
    [["template", "DoesNotExist"], /Unknown template .*Run template/],
    [["component"], /Usage:/],
    [["list", "extra"], /Usage:/],
    [["invalid"], /Usage:/],
  ]) {
    const result = run(args);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, error);
  }
  const help = run(["--help"]);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /component <name>/);
});
