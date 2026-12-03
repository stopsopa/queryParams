import { test, expect } from "@playwright/test";

import { flavours, other, expectQuery, expectDump, editorValue } from "./lib.ts";

const defaults = { text: "", radio: "option1", multiSelect: [], checkboxA: false, checkboxB: true };

for (const flavour of flavours) {
  const url = `./demo/${flavour}/url-serialiser.html`;

  test.describe(`UrlSerialiser Demo [${flavour}]`, () => {
    test("empty url = defaults", async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");
      await expect(item.getByTestId("text")).toHaveValue("");
      await expect(item.getByTestId("radio-option1")).toBeChecked();
      await expect(item.getByTestId("checkboxA")).not.toBeChecked();
      await expect(item.getByTestId("checkboxB")).toBeChecked();
      await expectDump(item, { params: defaults, diff: {} });
    });

    test("state is restored from the url", async ({ page }) => {
      await page.goto(`${url}?t=hello&r=option2&m=item1,item3&c1=true&c2=false`);
      const item = page.getByTestId("item");
      await expect(item.getByTestId("text")).toHaveValue("hello");
      await expect(item.getByTestId("radio-option2")).toBeChecked();
      await expect(item.getByTestId("multi-item1")).toBeChecked();
      await expect(item.getByTestId("multi-item2")).not.toBeChecked();
      await expect(item.getByTestId("multi-item3")).toBeChecked();
      await expect(item.getByTestId("checkboxA")).toBeChecked();
      await expect(item.getByTestId("checkboxB")).not.toBeChecked();
      const params = {
        text: "hello",
        radio: "option2",
        multiSelect: ["item1", "item3"],
        checkboxA: true,
        checkboxB: false,
      };
      await expectDump(item, { params, diff: params });
    });

    test("every control writes to the url", async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");

      await item.getByTestId("text").fill("abc");
      await expectQuery(page, { t: "abc" });

      await item.getByTestId("radio-option3").check();
      await expectQuery(page, { t: "abc", r: "option3" });

      await item.getByTestId("multi-item4").check();
      await item.getByTestId("multi-item2").check();
      await expectQuery(page, { t: "abc", r: "option3", m: "item2,item4" });

      await item.getByTestId("checkboxA").check();
      await item.getByTestId("checkboxB").uncheck();
      await expectQuery(page, {
        t: "abc",
        r: "option3",
        m: "item2,item4",
        c1: "true",
        c2: "false",
      });

      await expectDump(item, {
        params: { text: "abc", radio: "option3", multiSelect: ["item2", "item4"], checkboxA: true, checkboxB: false },
        diff: { text: "abc", radio: "option3", multiSelect: ["item2", "item4"], checkboxA: true, checkboxB: false },
      });
    });

    test("default value removes the key, foreign key stays", async ({ page }) => {
      await page.goto(`${url}?foreign=stays&t=abc&r=option2&c2=false`);
      const item = page.getByTestId("item");

      await item.getByTestId("text").fill("");
      await expectQuery(page, { foreign: "stays", r: "option2", c2: "false" });

      await item.getByTestId("radio-option1").check();
      await expectQuery(page, { foreign: "stays", c2: "false" });

      await item.getByTestId("checkboxB").check();
      await expectQuery(page, { foreign: "stays" });

      await expectDump(item, { params: defaults, diff: {} });
    });

    test("url stays readable: : , / are not percent encoded", async ({ page }) => {
      await page.goto(url);
      const text = page.getByTestId("item").getByTestId("text");
      await text.fill("https://github.com/a/b,c:d e");
      await expect.poll(() => new URL(page.url()).search).toBe("?t=https://github.com/a/b,c:d+e");
      await page.reload();
      await expect(text).toHaveValue("https://github.com/a/b,c:d e");
    });

    test("url bar at the top shows the current url and copies it", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(url);
      await expect(page.getByTestId("url")).toHaveText(page.url());

      await page.getByTestId("item").getByTestId("text").fill("a:b,c/d");
      await expect(page.getByTestId("url")).toHaveText(/=a:b,c\/d$/);
      await expect.poll(() => page.url()).toBe(await page.getByTestId("url").textContent());

      await page.getByTestId("copy").click();
      await expect(page.getByTestId("copy")).toHaveText("copied");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    });

    test("presets in the navigation: reset, example A, example B", async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");

      await page.getByTestId("example-a").click();
      const a = { text: "https://github.com/a/b,c:d", radio: "option2", multiSelect: ["item1", "item3"] };
      await expectDump(item, {
        params: { ...a, checkboxA: true, checkboxB: false },
        diff: { ...a, checkboxA: true, checkboxB: false },
      });
      // readable in the url
      await expect(page.getByTestId("url")).toHaveText(/\?t=https:\/\/github\.com\/a\/b,c:d&r=option2&m=item1,item3&/);

      await page.getByTestId("example-b").click();
      const b = { text: "hello", radio: "option3", multiSelect: ["item2", "item4"] };
      await expectDump(item, { params: { ...b, checkboxA: false, checkboxB: true }, diff: b });
      await expectQuery(page, { t: "hello", r: "option3", m: "item2,item4", foreign: "stays" });

      await page.getByTestId("off").click();
      await expectDump(item, { params: defaults, diff: {} });
      expect(new URL(page.url()).search).toBe("");
    });

    test("Enter in the text input does not submit the form", async ({ page }) => {
      await page.goto(`${url}?t=abc&r=option2&foreign=stays`);
      const item = page.getByTestId("item");
      await item.getByTestId("text").press("Enter");
      await item.getByTestId("checkboxA").check(); // gives a submitted form time to reload the page
      await expectQuery(page, { t: "abc", r: "option2", foreign: "stays", c1: "true" });
    });

    test("one state = one url: keys are in the order of the config, not in the order of clicking", async ({ page }) => {
      await page.goto(`${url}?foreign=stays`);
      const item = page.getByTestId("item");
      await item.getByTestId("checkboxA").check();
      await item.getByTestId("multi-item2").check();
      await item.getByTestId("radio-option3").check();
      await item.getByTestId("text").fill("abc");
      await expect.poll(() => new URL(page.url()).search).toBe("?foreign=stays&t=abc&r=option3&m=item2&c1=true");
    });

    test('back button: radio (history: "push") is undone step by step, typing is not', async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");

      await item.getByTestId("text").fill("abc"); // replaces the entry
      await item.getByTestId("radio-option2").check(); // new entry
      await item.getByTestId("text").fill("abcdef"); // replaces the entry
      await item.getByTestId("radio-option3").check(); // new entry
      await expectQuery(page, { t: "abcdef", r: "option3" });

      await page.goBack();
      await expectQuery(page, { t: "abcdef", r: "option2" });
      await expect(item.getByTestId("radio-option2")).toBeChecked();
      await expect(item.getByTestId("text")).toHaveValue("abcdef");

      await page.goBack();
      await expectQuery(page, { t: "abc" });
      await expect(item.getByTestId("radio-option1")).toBeChecked();
      await expect(item.getByTestId("text")).toHaveValue("abc");

      await page.goForward();
      await expect(item.getByTestId("radio-option2")).toBeChecked();
    });

    test("state survives reload", async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");
      await item.getByTestId("text").fill("reload me");
      await item.getByTestId("checkboxA").check();
      await expectQuery(page, { t: "reload me", c1: "true" });
      await page.reload();
      await expect(item.getByTestId("text")).toHaveValue("reload me");
      await expect(item.getByTestId("checkboxA")).toBeChecked();
    });

    test(`url opens with the same state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");
      await page.getByTestId("example-b").click();
      await expect(item.getByTestId("text")).toHaveValue("hello");
      const dump = await editorValue(item.getByTestId("dump"));

      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/url-serialiser\\.html\\?`));
      await expect(item.getByTestId("text")).toHaveValue("hello");
      await expectDump(item, JSON.parse(dump!));
    });
  });
}
