/**
 * Transpiles TypeScript files to JavaScript RIGHT NEXT to the source (x.ts -> x.js),
 * file by file, no bundling - output is loaded in the browser as native ES modules.
 *
 *   node scripts/transpile.ts            transpile once
 *   node scripts/transpile.ts --watch    transpile once and then on every change
 *   node scripts/transpile.ts --check    exit 1 if committed queryparams/core/*.js are missing or out of date (CI)
 *
 * esbuild without bundling does not touch import specifiers, so relative "./x.ts"
 * imports are rewritten here to "./x.js".
 */
import fs from "node:fs";
import path from "node:path";
import { transform } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");

const watch = process.argv.includes("--watch");
const check = process.argv.includes("--check");

// directories with files for the browser (not recursive)
// queryparams/core/*.js are committed (part of the library) - only these can be checked,
// demo/vanilla/*.js are gitignored and always generated
const dirs = check ? ["queryparams/core"] : ["queryparams/core", "demo/vanilla"];

function sources(): string[] {
  return dirs.flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir))
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts"))
      .map((name) => path.join(dir, name)),
  );
}

async function render(file: string): Promise<string> {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const { code } = await transform(source, {
    loader: "ts",
    format: "esm",
    target: "es2022",
    sourcefile: file,
  });
  const rewritten = code.replace(/(\b(?:from|import)\s*\(?\s*["'])(\.{1,2}\/[^"']+)\.ts(["'])/g, "$1$2.js$3");
  return `// GENERATED from ${path.basename(file)} by scripts/transpile.ts - do not edit, edit the .ts file\n${rewritten}`;
}

async function run(file: string): Promise<boolean> {
  const target = path.join(root, file.replace(/\.ts$/, ".js"));
  const code = await render(file);
  const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
  if (current === code) {
    return true;
  }
  if (check) {
    console.error(`out of date: ${path.relative(root, target)}`);
    return false;
  }
  fs.writeFileSync(target, code);
  console.log(`transpiled: ${file} -> ${path.basename(target)}`);
  return true;
}

const results = await Promise.all(sources().map(run));

if (results.includes(false)) {
  console.error("\nrun: pnpm transpile");
  process.exit(1);
}

if (watch) {
  console.log(`watching: ${dirs.join(", ")}`);
  for (const dir of dirs) {
    fs.watch(path.join(root, dir), (_event, name) => {
      if (name && name.endsWith(".ts") && fs.existsSync(path.join(root, dir, name))) {
        run(path.join(dir, name)).catch((e) => console.error(String(e)));
      }
    });
  }
}
