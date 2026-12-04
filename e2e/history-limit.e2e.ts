import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { flavours, expectQuery, editorValue } from "./lib.ts";

/**
 * The page exists to be opened in Safari by a human (see the boxes on the top of it).
 * Here, in Chromium, only that it works: Chromium does not refuse fast changes of the url.
 */
const stats = async (page: Page) => JSON.parse((await editorValue(page.getByTestId("stats"))) || "null");

for (const flavour of flavours) {
  const url = `./demo/${flavour}/history-limit.html`;

  test.describe(`History limit demo [${flavour}]`, () => {
    test("first tab explains the problem and how to use the page, the demo is in the second tab", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("History limit demo");
      await expect(page.locator("alert-box")).toHaveCount(2);
      await expect(page.locator('alert-box[type="warning"]')).toBeVisible();
      await expect(page.getByTestId("text")).toBeHidden();

      await page.getByTestId("tab-1").click();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("text")).toBeVisible();
      await expect(page.locator('alert-box[type="warning"]')).toBeHidden();

      await page.goBack();
      await expect(page.locator('alert-box[type="warning"]')).toBeVisible();
      await expect(page.locator('alert-box[type="warning"]')).toContainText("100 changes in 10 seconds");
      await expect(page.locator('alert-box[type="important"]')).toContainText("Safari");
    });

    test("typing: every character goes to the url, the three numbers agree", async ({ page }) => {
      await page.goto(`${url}?tab=1`);
      await page.getByTestId("text").pressSequentially("hello");
      await expectQuery(page, { tab: "1", t: "hello" });
      await expect
        .poll(async () => (await stats(page))?.typing)
        .toEqual({ "characters typed (input events)": 5, "characters in the field": 5, "characters in the url": 5 });
      expect((await stats(page))["the browser refused to change the url"]).toBe("0 times");
    });

    test("automatic test changes the url until stopped", async ({ page }) => {
      await page.goto(`${url}?tab=1`);
      await page.getByTestId("rate").selectOption("50");
      await page.getByTestId("auto-start").click();
      await expect
        .poll(async () => (await stats(page))["automatic test"]["changes of the url so far"])
        .toBeGreaterThan(20);
      await page.getByTestId("auto-stop").click();
      await expect.poll(async () => (await stats(page))["automatic test"].status).toBe("stopped");

      const after = await stats(page);
      expect(Number(new URL(page.url()).searchParams.get("n"))).toBe(
        after["automatic test"]["changes of the url so far"],
      );
      expect(after["automatic test"]["first refused change"]).toBe("none yet");
    });
  });
}
