import { test, expect } from "@playwright/test";

import type { Page } from "@playwright/test";

import { flavours, other, expectQuery, editorValue } from "./lib.ts";

/** the json shown next to each filter: the last call, what is in the url, what the state is */
const data = async (page: Page, name: string) =>
  JSON.parse((await editorValue(page.getByTestId(`${name}-dump`))) || "null");

/**
 * One row of tabs, the open one is in the url:
 *   ?tab=1   0 = the explanation, 1 = the problem, 2 and 3 = the two solutions
 */
for (const flavour of flavours) {
  const url = `./demo/${flavour}/null-reset.html`;

  test.describe(`Null and reset demo [${flavour}]`, () => {
    test("first tab explains the problem and the steps, the demo is in the other tabs", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Null and reset demo");
      await expect(page.locator('alert-box[type="warning"]')).toContainText("back to the default");
      await expect(page.locator('alert-box[alert="How to use this page"]')).toContainText("Go through the tabs");
      await expect(page.getByTestId("problem-high")).toBeHidden();

      await page.getByTestId("tab-1").click();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("problem-high")).toBeVisible();
      await expect(page.locator('alert-box[type="warning"]')).toBeHidden();
    });

    test("tab 1, the problem: null can not be chosen - the selection jumps back to the default", async ({ page }) => {
      await page.goto(`${url}?tab=1`);

      // every tab starts with its own steps
      await expect(page.getByTestId("problem-steps")).toContainText("jumps back to high");
      await expect(page.getByTestId("ownValue-steps")).toBeHidden();

      await page.getByTestId("problem-low").click();
      await expectQuery(page, { tab: "1", a: "low" });
      await expect(page.getByTestId("problem-verdict")).toHaveAttribute("type", "tip");

      await page.getByTestId("problem-none").click();
      // not ?a=none: the key is gone and "high" (the default) is selected
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("problem-high")).toBeChecked();
      await expect(page.getByTestId("problem-none")).not.toBeChecked();
      await expect(page.getByTestId("problem-verdict")).toHaveAttribute("type", "caution");
      await expect(page.getByTestId("problem-verdict")).toContainText('You chose null but the state is "high"');
      // the same story as raw data
      await expect
        .poll(() => data(page, "problem"))
        .toEqual({
          "1. the last call": 'setParam("priority", null)',
          "2. in the url after it": 'the key "a" is not in the url',
          "3. the state after it": { "params.priority": "high" },
          "is the state what was asked for": "NO",
          "about this param": { "key in the url": "a", default: "high", "is the state the default now": true },
        });
    });

    test('tab 2, a value of your own: "none" can be chosen, null still resets', async ({ page }) => {
      await page.goto(`${url}?tab=1`);
      await page.getByTestId("tab-2").click();
      await expectQuery(page, { tab: "2" });

      await expect(page.getByTestId("ownValue-steps")).toContainText("back to the default");

      await page.getByTestId("ownValue-low").click();
      await page.getByTestId("ownValue-none").click();
      await expectQuery(page, { tab: "2", b: "none" });
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
      await expect
        .poll(() => data(page, "ownValue"))
        .toMatchObject({
          "1. the last call": 'setParam("priority", "none")',
          "2. in the url after it": "b=none",
          "3. the state after it": { "params.priority": "none" },
          "is the state what was asked for": "YES",
        });
      await expect(page.getByTestId("ownValue-verdict")).toHaveAttribute("type", "tip");

      await page.getByTestId("ownValue-reset").click();
      await expectQuery(page, { tab: "2" });
      await expect(page.getByTestId("ownValue-high")).toBeChecked();
      await expect(page.getByTestId("ownValue-verdict")).toHaveAttribute("type", "tip");
    });

    test("tab 3, null is the default: null can be chosen, and is not written to the url", async ({ page }) => {
      await page.goto(`${url}?tab=3`);
      await expect(page.getByTestId("nullDefault-none")).toBeVisible();
      await expect(page.getByTestId("nullDefault-none")).toBeChecked();
      await expect(page.getByTestId("nullDefault-steps")).toContainText("a default is never written");

      await page.getByTestId("nullDefault-high").click();
      await expectQuery(page, { tab: "3", c: "high" });

      await page.getByTestId("nullDefault-none").click();
      await expectQuery(page, { tab: "3" });
      await expect(page.getByTestId("nullDefault-none")).toBeChecked();
      await expect(page.getByTestId("nullDefault-verdict")).toHaveAttribute("type", "tip");
      await expect(page.getByTestId("nullDefault-verdict")).toContainText("You chose null and the state is null");
      await expect
        .poll(() => data(page, "nullDefault"))
        .toEqual({
          "1. the last call": 'setParam("priority", null)',
          "2. in the url after it": 'the key "c" is not in the url',
          "3. the state after it": { "params.priority": null },
          "is the state what was asked for": "YES",
          "about this param": { "key in the url": "c", default: null, "is the state the default now": true },
        });
    });

    test("the open tab is in the url: reload keeps it, the back button walks back through the tabs", async ({
      page,
    }) => {
      await page.goto(url);
      await expect(page.locator('alert-box[type="warning"]')).toBeVisible();

      await page.getByTestId("tab-1").click();
      await page.getByTestId("tab-2").click();
      await page.getByTestId("tab-3").click();
      await expectQuery(page, { tab: "3" });
      await expect(page.getByTestId("nullDefault-high")).toBeVisible();
      await expect(page.getByTestId("problem-high")).toBeHidden();

      await page.reload();
      await expect(page.getByTestId("nullDefault-high")).toBeVisible();

      await page.goBack();
      await expectQuery(page, { tab: "2" });
      await expect(page.getByTestId("ownValue-high")).toBeVisible();

      await page.goBack();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("problem-high")).toBeVisible();

      await page.goBack();
      await expectQuery(page, {});
      await expect(page.locator('alert-box[type="warning"]')).toBeVisible();
      await expect(page.getByTestId("problem-high")).toBeHidden();
    });

    test(`url opens with the same tabs and state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(`${url}?tab=2&b=none`);
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/null-reset\\.html\\?tab=2&b=none`));
      await expect(page.getByTestId("ownValue-none")).toBeVisible();
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
    });
  });
}
