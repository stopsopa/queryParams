/**
 * Prints the url of the "LZ-String Demo" (lz-string.html in demo/react and demo/vanilla) for given code and language.
 * Used to precompute href of the example buttons of that demo.
 *
 *   code      stdin
 *   --lang    one of the languages from demo/vanilla/lzConfig.ts (default: typescript)
 *   --url     optional, url of the page to put in front of the query string
 *
 *   cat demo/snippets/fibonacci.python.txt | node scripts/precomputeUrl.ts --lang python
 *   # ?l=python&c=CYUwZg...
 *
 *   cat demo/snippets/fibonacci.python.txt | node scripts/precomputeUrl.ts --lang python --url http://localhost:5173/demo/vanilla/lz-string.html
 *   # http://localhost:5173/demo/vanilla/lz-string.html?l=python&c=CYUwZg...
 *
 * It uses the same config and the same library as the pages, so the result is exactly what
 * the page itself writes to the url for that state.
 */
import fs from "node:fs";
import { parseArgs } from "node:util";

import LZString from "lz-string";

import { createQueryParams } from "../queryparams/core/queryParams.ts";
import lzConfig, { defaultLanguage, languages } from "../demo/vanilla/lzConfig.ts";

import type { Language } from "../demo/vanilla/lzConfig.ts";

/** query string (with "?") for given state of the demo */
export default function precomputeUrl(code: string, lang: Language): string {
  const qp = createQueryParams(lzConfig(LZString));

  return `?${qp.apply("", { lang, code })}`;
}

// executed directly (not imported)
if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      lang: { type: "string", default: defaultLanguage },
      url: { type: "string", default: "" },
    },
  });

  if (!languages.includes(values.lang as Language)) {
    console.error(`precomputeUrl.ts: --lang "${values.lang}" is not one of: ${languages.join(", ")}`);
    process.exit(1);
  }

  if (process.stdin.isTTY) {
    console.error(`precomputeUrl.ts: give the code on stdin:   cat file | node scripts/precomputeUrl.ts --lang python`);
    process.exit(1);
  }

  const code = fs.readFileSync(0, "utf8");

  console.log(`${values.url}${precomputeUrl(code, values.lang as Language)}`);
}
