/**
 * Runs after "vite build". Copies to dist/ what Vite does not build, AS IT IS and at the same
 * relative paths as in the repository, so relative urls work the same locally and on GitHub Pages:
 *
 *   queryparams/      the library (skill directory: SKILL.md, .ts sources and transpiled .js)
 *   demo/vanilla/     raw html pages + their transpiled .js (native ESM, no bundler)
 *   gcp-css.css, demo/demo.css   stylesheets linked from the vanilla pages
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");

function copy(relative: string, filter: (name: string) => boolean = () => true) {
  const from = path.join(root, relative);
  const to = path.join(dist, relative);
  fs.cpSync(from, to, {
    recursive: true,
    filter: (src) => fs.statSync(src).isDirectory() || filter(path.basename(src)),
  });
  console.log(`copied: ${relative}`);
}

copy("queryparams");
copy("demo/vanilla", (name) => name.endsWith(".html") || name.endsWith(".js"));
// tabs of the "Null and reset demo" (native JS flavour loads them as files)
copy("demo/tabs", (name) => name.endsWith(".css") || name.endsWith(".js"));
copy("gcp-css.css");
copy("demo/demo.css");
