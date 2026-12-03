/**
 * Prepares what the browser needs to read env vars (https://github.com/stopsopa/envprocessor):
 *
 *   public/preprocessed.js   window.process.env = { only vars matching EXPOSE_EXTRA_ENV_VARIABLES }
 *                            Vite serves public/ from the root in dev and copies it to dist/.
 *                            Loaded with <script src="../../preprocessed.js"> before the code of the page.
 *
 *   demo/vanilla/env.js      copy of envprocessor (+ env.d.ts with types) for pages using native ESM,
 *                            which can't resolve bare "envprocessor":   import { getThrow } from "./env.js";
 *                            React pages are bundled:                   import { getThrow } from "envprocessor";
 *
 * All three files are generated and gitignored. Run by: pnpm dev, pnpm build (pnpm preprocess).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import "./env.ts";

const root = path.resolve(import.meta.dirname, "..");

const lib = path.join(root, "node_modules/envprocessor/dist");

const result = spawnSync(
  process.execPath,
  [path.join(lib, "esm/cli.js"), "--maskEnv", "EXPOSE_EXTRA_ENV_VARIABLES", "--verbose", "public/preprocessed.js"],
  { cwd: root, stdio: "inherit" },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

fs.copyFileSync(path.join(lib, "esm/env.js"), path.join(root, "demo/vanilla/env.js"));
fs.copyFileSync(path.join(lib, "types/env.d.ts"), path.join(root, "demo/vanilla/env.d.ts"));

console.log("copied: envprocessor -> demo/vanilla/env.js, env.d.ts");
