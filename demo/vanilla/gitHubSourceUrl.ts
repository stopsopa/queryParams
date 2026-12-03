// native ESM in the browser can not resolve bare "envprocessor" - ./env.js is its copy (scripts/preprocess.ts)
import { all, getThrow } from "./env.js";

/**
 * Link to a file of this repository on GitHub, built from env vars exposed to the browser
 * (.env -> EXPOSE_EXTRA_ENV_VARIABLES -> public/preprocessed.js -> window.process.env).
 */
if (Object.keys(all()).length === 0) {
  throw new Error(`env vars are not available: <script src="../../preprocessed.js"> has to be loaded before this code`);
}

export default function gitHubSourceUrl(file: string): string {
  return `${getThrow("PUBLIC_GITHUB_URL")}/blob/${getThrow("PUBLIC_GITHUB_BRANCH")}/${file}`;
}
