import { test, expect } from "@playwright/test";

import { flavours, other, expectQuery, expectDump } from "./lib.ts";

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
      await page.goto(`${url}?text=hello&radio=option2&multiSelect=["item1","item3"]&checkboxA=true&checkboxB=false`);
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
      await expectQuery(page, { text: "abc" });

      await item.getByTestId("radio-option3").check();
      await expectQuery(page, { text: "abc", radio: "option3" });

      await item.getByTestId("multi-item4").check();
      await item.getByTestId("multi-item2").check();
      await expectQuery(page, { text: "abc", radio: "option3", multiSelect: '["item2","item4"]' });

      await item.getByTestId("checkboxA").check();
      await item.getByTestId("checkboxB").uncheck();
      await expectQuery(page, {
        text: "abc",
        radio: "option3",
        multiSelect: '["item2","item4"]',
        checkboxA: "true",
        checkboxB: "false",
      });

      await expectDump(item, {
        params: { text: "abc", radio: "option3", multiSelect: ["item2", "item4"], checkboxA: true, checkboxB: false },
        diff: { text: "abc", radio: "option3", multiSelect: ["item2", "item4"], checkboxA: true, checkboxB: false },
      });
    });

    test("default value removes the key, foreign key stays", async ({ page }) => {
      await page.goto(`${url}?foreign=stays&text=abc&radio=option2&checkboxB=false`);
      const item = page.getByTestId("item");

      await item.getByTestId("text").fill("");
      await expectQuery(page, { foreign: "stays", radio: "option2", checkboxB: "false" });

      await item.getByTestId("radio-option1").check();
      await expectQuery(page, { foreign: "stays", checkboxB: "false" });

      await item.getByTestId("checkboxB").check();
      await expectQuery(page, { foreign: "stays" });

      await expectDump(item, { params: defaults, diff: {} });
    });

    test("setParams: many params at once and reset", async ({ page }) => {
      await page.goto(`${url}?foreign=stays`);
      const item = page.getByTestId("item");

      await item.getByTestId("reconfigure").click();
      await expectQuery(page, {
        foreign: "stays",
        text: "reconfigured",
        radio: "option3",
        multiSelect: '["item2","item4"]',
        checkboxA: "true",
        checkboxB: "false",
      });
      await expect(item.getByTestId("text")).toHaveValue("reconfigured");
      await expect(item.getByTestId("multi-item2")).toBeChecked();

      await item.getByTestId("reset").click();
      await expectQuery(page, { foreign: "stays" });
      await expect(item.getByTestId("text")).toHaveValue("");
      await expectDump(item, { params: defaults, diff: {} });
    });

    test("state survives reload", async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");
      await item.getByTestId("text").fill("reload me");
      await item.getByTestId("checkboxA").check();
      await expectQuery(page, { text: "reload me", checkboxA: "true" });
      await page.reload();
      await expect(item.getByTestId("text")).toHaveValue("reload me");
      await expect(item.getByTestId("checkboxA")).toBeChecked();
    });

    test(`url opens with the same state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(url);
      const item = page.getByTestId("item");
      await item.getByTestId("reconfigure").click();
      await expect(item.getByTestId("text")).toHaveValue("reconfigured");
      const dump = await item.getByTestId("dump").textContent();

      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/url-serialiser\\.html\\?`));
      await expect(item.getByTestId("text")).toHaveValue("reconfigured");
      await expectDump(item, JSON.parse(dump!));
    });
  });
}
