import { test, expect } from "@playwright/test";

import { flavours, other, expectQuery } from "./lib.ts";

for (const flavour of flavours) {
  const url = `./demo/${flavour}/null-reset.html`;

  test.describe(`Null and reset demo [${flavour}]`, () => {
    test("explains the problem and the steps", async ({ page }) => {
      await page.goto(url);
      await expect(page.locator('alert-box[type="warning"]')).toContainText("back to the default");
      await expect(page.locator('alert-box[type="important"]')).toContainText("1. The problem");
    });

    test("tab 1, the problem: null can not be chosen - the selection jumps back to the default", async ({ page }) => {
      await page.goto(url);

      await page.getByTestId("problem-low").click();
      await expectQuery(page, { a: "low" });
      await expect(page.getByTestId("problem-verdict")).toHaveAttribute("type", "tip");

      await page.getByTestId("problem-none").click();
      // not ?a=none: the key is gone and "high" (the default) is selected
      await expectQuery(page, {});
      await expect(page.getByTestId("problem-high")).toBeChecked();
      await expect(page.getByTestId("problem-none")).not.toBeChecked();
      await expect(page.getByTestId("problem-verdict")).toHaveAttribute("type", "caution");
      await expect(page.getByTestId("problem-verdict")).toContainText('You chose null but the state is "high"');
    });

    test('tab 2, a value of your own: "none" can be chosen, null still resets', async ({ page }) => {
      await page.goto(url);
      await page.getByTestId("tab-1").click();
      await expectQuery(page, { tab: "1" });

      await page.getByTestId("ownValue-low").click();
      await page.getByTestId("ownValue-none").click();
      await expectQuery(page, { tab: "1", b: "none" });
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
      await expect(page.getByTestId("ownValue-verdict")).toHaveAttribute("type", "tip");

      await page.getByTestId("ownValue-reset").click();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("ownValue-high")).toBeChecked();
      await expect(page.getByTestId("ownValue-verdict")).toHaveAttribute("type", "tip");
    });

    test("tab 3, null is the default: null can be chosen, and is not written to the url", async ({ page }) => {
      await page.goto(`${url}?tab=2`);
      await expect(page.getByTestId("nullDefault-none")).toBeVisible();
      await expect(page.getByTestId("nullDefault-none")).toBeChecked();

      await page.getByTestId("nullDefault-high").click();
      await expectQuery(page, { tab: "2", c: "high" });

      await page.getByTestId("nullDefault-none").click();
      await expectQuery(page, { tab: "2" });
      await expect(page.getByTestId("nullDefault-none")).toBeChecked();
      await expect(page.getByTestId("nullDefault-verdict")).toHaveAttribute("type", "tip");
      await expect(page.getByTestId("nullDefault-verdict")).toContainText("You chose null and the state is null");
    });

    test("the open tab is in the url: reload keeps it, the back button walks back through the tabs", async ({
      page,
    }) => {
      await page.goto(url);
      await expect(page.getByTestId("problem-high")).toBeVisible();

      await page.getByTestId("tab-1").click();
      await page.getByTestId("tab-2").click();
      await expectQuery(page, { tab: "2" });
      await expect(page.getByTestId("nullDefault-high")).toBeVisible();
      await expect(page.getByTestId("problem-high")).toBeHidden();

      await page.reload();
      await expect(page.getByTestId("nullDefault-high")).toBeVisible();

      await page.goBack();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("ownValue-high")).toBeVisible();

      await page.goBack();
      await expectQuery(page, {});
      await expect(page.getByTestId("problem-high")).toBeVisible();
    });

    test(`url opens with the same state in ${other(flavour)}`, async ({ page }) => {
      await page.goto(`${url}?tab=1&b=none`);
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
      await page.getByTestId("other-flavour").click();
      await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/null-reset\\.html\\?tab=1&b=none`));
      await expect(page.getByTestId("ownValue-none")).toBeVisible();
      await expect(page.getByTestId("ownValue-none")).toBeChecked();
    });
  });
}
