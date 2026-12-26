#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = "apps/web/src";
const ui = web + "/ui";
const gallery = web + "/examples/Examples.tsx";
const tokens = "design/tokens.css";
const templates = {
  "catalog-filter": {
    summary: "Search, select and render a long list.",
    components: ["FilterBox", "VirtualList", "TreeRow"],
    examples: [web + "/catalog/Explorer.tsx", web + "/catalog/RunsList.tsx"],
  },
  "section-form": {
    summary: "Group labelled native controls in an inspector section.",
    components: ["Section", "Checkbox", "Select", "Input", "Slider"],
    examples: [gallery],
  },
  confirmation: {
    summary: "Accessible confirmation with cancel and commit actions.",
    components: ["Modal", "ModalActions", "Button"],
    examples: [web + "/catalog/DeleteDialog.tsx"],
  },
};

const help = `Usage: node tools/ui.mjs <command>
  list                 List source-defined components and import boundaries.
  component <name>     Read the definition, styles and real JSX usage paths.
  template [name]      List compositions or locate their real source.
  doctor               Verify all template and design references.
  help                 Show this help.`;

function read(path) {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch (err) {
    throw new Error(`Cannot read ${path}: ${err.message}`);
  }
}

function files(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true })
    .flatMap((entry) => {
      const path = dir + "/" + entry.name;
      if (entry.isDirectory()) return files(path);
      return entry.isFile() && /\.tsx$/.test(path) && !/\.(test|spec)\.tsx$/.test(path) ? [path] : [];
    }).sort();
}

function discover() {
  const barrel = read(ui + "/index.ts");
  const exported = new Set(
    [...barrel.matchAll(/^\s*export\s*\{([^}]+)\}\s*from\s/mg)]
      .flatMap((m) => m[1].split(",").map((name) => name.trim().split(/\s+as\s+/).at(-1)))
  );
  const catalog = new Map();
  for (const path of files(ui)) {
    const source = read(path);
    // The shared TSX modules declare components as exported PascalCase functions or values.
    for (const [, name] of source.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+([A-Z][A-Za-z0-9]*)\b/gm)) {
      if (!/[a-z]/.test(name)) continue;
      if (catalog.has(name)) throw new Error(`Duplicate component ${name}: ${catalog.get(name).path}, ${path}`);
      catalog.set(name, { path, source, entry: exported.has(name) ? "barrel" : "direct" });
    }
  }
  if (!catalog.size) throw new Error(`No components found in ${ui}.`);
  return catalog;
}

function usage(path, name) {
  const tag = new RegExp(`<${name}(?=[\\s/>])`);
  const lines = read(path).split("\n");
  const index = lines.findIndex((line) => tag.test(line));
  return index === -1 ? null : `${path}:${index + 1}`;
}

function component(catalog, name) {
  const detail = catalog.get(name);
  if (!detail) throw new Error(`Unknown component "${name}". Run list for available names.`);
  const styles = detail.path.replace(/\.tsx$/, ".module.css");
  const examples = [...new Set([gallery, ...Object.values(templates).flatMap((t) => t.examples), ...files(web)])];
  const used = examples.filter((p) => p !== detail.path).map((p) => usage(p, name)).filter(Boolean);
  console.log(`${name} | ${detail.path} | ${detail.entry}`);
  if (existsSync(join(root, styles))) console.log(`Styles: ${styles}`);
  console.log(`Tokens: ${tokens}`);
  console.log("Example usages (up to 12):");
  for (const loc of used.slice(0, 12)) console.log(`  ${loc}`);
  if (!used.length) console.log("  No JSX call sites found.");
  console.log(`\n--- ${detail.path} ---\n${detail.source.trimEnd()}`);
}

function references(catalog, name, template) {
  for (const path of template.examples) read(path);
  return template.components.map((nameOfComponent) => {
    if (!catalog.has(nameOfComponent)) throw new Error(`Template ${name}: unknown component ${nameOfComponent}`);
    const locations = template.examples.map((path) => usage(path, nameOfComponent)).filter(Boolean);
    if (!locations.length) throw new Error(`Template ${name}: no ${nameOfComponent} JSX usage in its examples.`);
    return { name: nameOfComponent, locations };
  });
}

function run([command = "help", name, ...extra]) {
  if (extra.length || !["list", "component", "template", "doctor", "help", "--help", "-h"].includes(command)
    || (["list", "doctor", "help", "--help", "-h"].includes(command) && name)
    || (command === "component" && !name)) throw new Error(help);
  if (["help", "--help", "-h"].includes(command)) return console.log(help);
  const catalog = discover();
  if (command === "list") {
    for (const [key, detail] of [...catalog].sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`${key}\t${detail.entry}\t${detail.path}`);
    }
  } else if (command === "component") {
    component(catalog, name);
  } else if (command === "template") {
    if (!name) {
      for (const [key, detail] of Object.entries(templates)) console.log(`${key}\t${detail.summary}`);
    } else {
      if (!Object.hasOwn(templates, name)) throw new Error(`Unknown template "${name}". Run template for available names.`);
      const detail = templates[name];
      console.log(`${name}: ${detail.summary}\nReference compositions, not copied business logic:`);
      for (const { name: block, locations } of references(catalog, name, detail)) {
        console.log(`  ${block}: ${locations.join(", ")}`);
      }
    }
  } else {
    read(tokens);
    read(gallery);
    for (const [key, template] of Object.entries(templates)) references(catalog, key, template);
    console.log(`OK: ${catalog.size} source components, ${Object.keys(templates).length} checked templates.`);
  }
}

try {
  run(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
