import { test, expect } from "@playwright/test";

import { flavours, other, expectQuery, expectDump } from "./lib.ts";

const defaults = { text: "", radio: "radio1", multiSelect: [], checkboxA: false, checkboxB: true };

for (const flavour of flavours) {
  const url = `./demo/${flavour}/url-serialiser-mod.html`;

  test.describe(`UrlSerialiser Mod Demo [${flavour}]`, () => {
    test("empty url = no components", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByTestId("add")).toBeVisible();
      await expect(page.getByTestId("list")).toHaveText("");
      await expect(page.getByTestId(/^item-/)).toHaveCount(0);
    });

    test("components are created from the url", async ({ page }) => {
      await page.goto(`${url}?t-1=aaa&t-3=cccc&r-3=radio2&m-3=["item2"]&c1-3=1&c2-3=0`);
      await expect(page.getByTestId("list")).toHaveText("1, 3");
      await expect(page.getByTestId(/^item-/)).toHaveCount(2);

      const one = page.getByTestId("item-1");
      const three = page.getByTestId("item-3");

      await expect(one.getByTestId("text")).toHaveValue("aaa");
      await expectDump(one, { params: { ...defaults, text: "aaa" }, path: "t-1=aaa" });

      await expect(three.getByTestId("text")).toHaveValue("cccc");
      await expect(three.getByTestId("radio-radio2")).toBeChecked();
      await expect(three.getByTestId("multi-item2")).toBeChecked();
      await expect(three.getByTestId("checkboxA")).toBeChecked();
      await expect(three.getByTestId("checkboxB")).not.toBeChecked();
      await expectDump(three, {
        params: { text: "cccc", radio: "radio2", multiSelect: ["item2"], checkboxA: true, checkboxB: false },
        path: "c1-3=1&c2-3=0&m-3=%5B%22item2%22%5D&r-3=radio2&t-3=cccc",
      });
    });

    test("add components", async ({ page }) => {
      await page.goto(url);
      await page.getByTestId("add").click();
      await expectQuery(page, { "t-1": "" });
      await page.getByTestId("add").click();
      await expectQuery(page, { "t-1": "", "t-2": "" });
      await expect(page.getByTestId("list")).toHaveText("1, 2");
      await expect(page.getByTestId(/^item-/)).toHaveCount(2);
    });

    test("controls write only to own keys", async ({ page }) => {
      await page.goto(`${url}?t-1=aaa&t-2=bbb&foreign=stays`);
      const two = page.getByTestId("item-2");

      await two.getByTestId("text").fill("changed");
      await two.getByTestId("radio-radio3").check();
      await two.getByTestId("multi-item1").check();
      await two.getByTestId("multi-item3").check();
      await two.getByTestId("checkboxA").check();
      await two.getByTestId("checkboxB").uncheck();

      await expectQuery(page, {
        foreign: "stays",
        "t-1": "aaa",
        "t-2": "changed",
        "r-2": "radio3",
        "m-2": '["item1","item3"]',
        "c1-2": "1",
        "c2-2": "0",
      });

      await expect(page.getByTestId("item-1").getByTestId("text")).toHaveValue("aaa");
      await expectDump(page.getByTestId("item-1"), { params: { ...defaults, text: "aaa" }, path: "t-1=aaa" });

      // back to defaults removes the keys
      await two.getByTestId("radio-radio1").check();
      await two.getByTestId("checkboxA").uncheck();
      await two.getByTestId("checkboxB").check();
      await expectQuery(page, { foreign: "stays", "t-1": "aaa", "t-2": "changed", "m-2": '["item1","item3"]' });
    });

    test("reconfigure: many params in one go, toggles between two states", async ({ page }) => {
      await page.goto(`${url}?t-1=aaa&t-2=bbb`);
      const two = page.getByTestId("item-2");

      await two.getByTestId("reconfigure").click();
      await expectQuery(page, { "t-1": "aaa", "t-2": "text-2", "r-2": "radio2", "m-2": '["item1","item4"]' });
      await expect(two.getByTestId("text")).toHaveValue("text-2");

      await two.getByTestId("reconfigure").click();
      await expectQuery(page, {
        "t-1": "aaa",
        "t-2": "text-2 second state",
        "r-2": "radio3",
        "m-2": '["item2","item3"]',
        "c1-2": "1",
        "c2-2": "0",
      });
      await expect(two.getByTestId("text")).toHaveValue("text-2 second state");
    });

    test("delete removes only keys of that component", async ({ page }) => {
      await page.goto(`${url}?t-1=aaa&r-1=radio2&t-2=bbb&c1-2=1&foreign=stays`);
      await page.getByTestId("item-1").getByTestId("delete").click();
      await expectQuery(page, { "t-2": "bbb", "c1-2": "1", foreign: "stays" });
      await expect(page.getByTestId(/^item-/)).toHaveCount(1);
      await expect(page.getByTestId("list")).toHaveText("2");
      await expect(page.getByTestId("item-2").getByTestId("text")).toHaveValue("bbb");
    });

    test("state survives reload", async ({ page }) => {
      await page.goto(`${url}?t-1=aaa`);
      await page.getByTestId("item-1").getByTestId("reconfigure").click();
      await expect(page.getByTestId("item-1").getByTestId("text")).toHaveValue("text-1");
      await page.reload();
      await expect(page.getByTestId("item-1").getByTestId("text")).toHaveValue("text-1");
      await expect(page.getByTestId("item-1").getByTestId("radio-radio2")).toBeChecked();
    });

    test(`url opens with the same state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(`${url}?t-1=aaa&t-3=cccc`);
      await page.getByTestId("item-3").getByTestId("reconfigure").click();
      await expect(page.getByTestId("item-3").getByTestId("text")).toHaveValue("text-3");
      const dumps = await page.getByTestId("dump").allTextContents();

      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/url-serialiser-mod\\.html\\?`));
      await expect(page.getByTestId("item-3").getByTestId("text")).toHaveValue("text-3");
      await expectDump(page.getByTestId("item-1"), JSON.parse(dumps[0]));
      await expectDump(page.getByTestId("item-3"), JSON.parse(dumps[1]));
    });
  });
}
