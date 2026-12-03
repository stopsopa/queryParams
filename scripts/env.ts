/**
 * Loads .env to process.env for node scripts and configs (vite.config.ts, playwright.config.ts,
 * scripts/*.ts). Import it for the side effect BEFORE reading any variable:
 *
 *   import "./scripts/env.ts";
 *   import { getIntegerThrow } from "envprocessor";
 *
 *   const port = getIntegerThrow("DEV_PORT");   // throws with clear message when missing / not integer
 *
 * Read variables through envprocessor getters, not through raw process.env.X.
 *
 * - file: env var ENVFILE or ".env" in the root of the repository
 * - variables already present in the environment win over the file (xx.ts sources the same
 *   file in bash first, CI can inject values), so every tool sees the same values
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

export const envFile = path.resolve(root, process.env.ENVFILE || ".env");

if (!fs.existsSync(envFile)) {
  throw new Error(
    `scripts/env.ts: file "${envFile}" doesn't exist (.env is committed to the repository: git checkout .env)`,
  );
}

process.loadEnvFile(envFile);
