import fs from "node:fs";

import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { flavours, other, expectQuery, editorValue } from "./lib.ts";

import precomputeUrl from "../scripts/precomputeUrl.ts";

const snippet = (language: string) => fs.readFileSync(`demo/snippets/fibonacci.${language}.txt`, "utf8");

/** content of the code editor, once the <ace-editor> is initialized */
const code = async (page: Page) => {
  const editor = page.locator("#code");
  await editor.waitFor({ state: "attached" });
  await editor.evaluate(async (element) => {
    await customElements.whenDefined("ace-editor");
    await (element as HTMLElement & { ready: Promise<unknown> }).ready;
  });
  return editorValue(editor);
};

const stats = async (page: Page) => JSON.parse((await editorValue(page.getByTestId("stats"))) || "null");

for (const flavour of flavours) {
  const url = `./demo/${flavour}/lz-string.html`;

  test.describe(`LZ-String Demo [${flavour}]`, () => {
    test("empty url = empty editor, default language", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByTestId("lang")).toHaveValue("typescript");
      expect(await code(page)).toBe("");
      await expect(page.locator("#code")).toHaveAttribute("lang", "typescript");
    });

    test("href of the example buttons is what scripts/precomputeUrl.ts gives for the snippets", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByTestId("example-typescript")).toHaveAttribute(
        "href",
        precomputeUrl(snippet("typescript"), "typescript"),
      );
      await expect(page.getByTestId("example-python")).toHaveAttribute(
        "href",
        precomputeUrl(snippet("python"), "python"),
      );
    });

    test("presets: TypeScript, Python, reset", async ({ page }) => {
      await page.goto(url);

      await page.getByTestId("example-python").click();
      await expect(page.getByTestId("lang")).toHaveValue("python");
      await expect(page.locator("#code")).toHaveAttribute("lang", "python");
      expect(await code(page)).toBe(snippet("python"));
      expect(new URL(page.url()).search).toBe(precomputeUrl(snippet("python"), "python"));

      await page.getByTestId("example-typescript").click();
      await expect(page.getByTestId("lang")).toHaveValue("typescript");
      expect(await code(page)).toBe(snippet("typescript"));
      // default language is not in the url
      expect(new URL(page.url()).searchParams.has("l")).toBe(false);

      // compressed is shorter than plain percent encoded code
      const numbers = await stats(page);
      expect(numbers["characters of code"]).toBe(snippet("typescript").length);
      expect(numbers["in the url, compressed with lz-string"]).toBeLessThan(
        numbers["in the url, if it was not compressed"] * 0.7,
      );

      await page.getByTestId("off").click();
      expect(await code(page)).toBe("");
      expect(new URL(page.url()).search).toBe("");
    });

    test("changing the language writes readable param, code stays", async ({ page }) => {
      await page.goto(`${url}${precomputeUrl("const a = 1;\n", "typescript")}`);
      expect(await code(page)).toBe("const a = 1;\n");

      await page.getByTestId("lang").selectOption("python");
      await expect.poll(() => new URL(page.url()).searchParams.get("l")).toBe("python");
      await expect(page.locator("#code")).toHaveAttribute("lang", "python");
      expect(await code(page)).toBe("const a = 1;\n");

      // back to default: key removed
      await page.getByTestId("lang").selectOption("typescript");
      await expect.poll(() => new URL(page.url()).searchParams.has("l")).toBe(false);
    });

    test("back button returns to the previous language, the editor follows", async ({ page }) => {
      await page.goto(url);
      await code(page);
      await page.getByTestId("lang").selectOption("python");
      await page.getByTestId("lang").selectOption("json");
      await expect(page.locator("#code")).toHaveAttribute("lang", "json");

      await page.goBack();
      await expect(page.getByTestId("lang")).toHaveValue("python");
      await expect(page.locator("#code")).toHaveAttribute("lang", "python");

      await page.goBack();
      await expect(page.getByTestId("lang")).toHaveValue("typescript");
      expect(new URL(page.url()).search).toBe("");
    });

    test("typing in the editor updates the url, reload restores it", async ({ page }) => {
      await page.goto(`${url}?l=python`);
      await code(page);

      await page.locator("#code").click();
      await page.keyboard.type("print('hello: , /')");

      await expectQuery(page, { l: "python", c: precomputeUrl("print('hello: , /')", "python").split("&c=")[1] });

      await page.reload();
      expect(await code(page)).toBe("print('hello: , /')");
      await expect(page.getByTestId("lang")).toHaveValue("python");
    });

    test("damaged value in the url gives empty editor", async ({ page }) => {
      await page.goto(`${url}?c=!!!not-lz-string!!!`);
      expect(await code(page)).toBe("");
    });

    test(`url opens with the same state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(url);
      await page.getByTestId("example-python").click();
      await expect(page.getByTestId("lang")).toHaveValue("python");
      expect(await code(page)).toBe(snippet("python"));

      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/lz-string\\.html\\?`));
      expect(await code(page)).toBe(snippet("python"));
      await expect(page.getByTestId("lang")).toHaveValue("python");
    });
  });
}
