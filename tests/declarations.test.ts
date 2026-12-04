import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import ts from "typescript";

/**
 * pnpm test
 *
 * queryparams/core/*.d.ts are generated next to the .js files for projects which use the library
 * without its .ts sources. This test is such a project: the .js and .d.ts files (and nothing else)
 * are copied to a temporary directory together with tests/jsConsumer.js, which is then typechecked.
 */
const root = path.resolve(import.meta.dirname, "..");

describe("generated .d.ts files", () => {
  it("give a JavaScript project the real types (tests/jsConsumer.js passes the typecheck)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "queryparams-js-"));

    try {
      const core = path.join(dir, "queryparams/core");
      fs.mkdirSync(core, { recursive: true });
      fs.mkdirSync(path.join(dir, "tests"));

      const copied = fs
        .readdirSync(path.join(root, "queryparams/core"))
        .filter((name) => name.endsWith(".js") || name.endsWith(".d.ts"));

      for (const name of copied) {
        fs.copyFileSync(path.join(root, "queryparams/core", name), path.join(core, name));
      }
      fs.copyFileSync(path.join(root, "tests/jsConsumer.js"), path.join(dir, "tests/jsConsumer.js"));

      // every .js of the library has its .d.ts
      assert.deepStrictEqual(
        copied.filter((name) => name.endsWith(".d.ts")).map((name) => name.replace(/\.d\.ts$/, "")),
        copied.filter((name) => name.endsWith(".js")).map((name) => name.replace(/\.js$/, "")),
      );

      const program = ts.createProgram([path.join(dir, "tests/jsConsumer.js")], {
        allowJs: true,
        checkJs: true,
        noEmit: true,
        strict: true,
        target: ts.ScriptTarget.ES2023,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        lib: ["lib.es2023.d.ts", "lib.dom.d.ts"],
        types: [],
        // the .d.ts files themselves are checked too
        skipLibCheck: false,
      });

      const errors = ts
        .getPreEmitDiagnostics(program)
        .map(
          (d) =>
            `${d.file ? path.basename(d.file.fileName) : ""}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`,
        );

      assert.deepStrictEqual(errors, []);

      // the types came from the .d.ts files, not from somewhere else
      const used = program.getSourceFiles().map((file) => path.relative(dir, file.fileName));
      assert.ok(used.includes("queryparams/core/queryParams.d.ts"));
      assert.ok(used.includes("queryparams/core/locationStore.d.ts"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
