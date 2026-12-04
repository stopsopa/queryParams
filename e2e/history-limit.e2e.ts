import { test, expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { flavours, other, expectQuery, editorValue } from "./lib.ts";

/**
 * The page exists to be opened in Safari by a human (see the boxes in its first tab).
 * Here, in Chromium, only that it works: Chromium does not refuse fast changes of the url,
 * so both demos (as usual / with fastChanging: true) behave the same.
 */
const stats = async (demo: Locator) => JSON.parse((await editorValue(demo.getByTestId("stats"))) || "null");

const demos = [
  { mode: "normal", tab: "1", text: "t", counter: "n" },
  { mode: "fast", tab: "2", text: "f", counter: "m" },
] as const;

for (const flavour of flavours) {
  const url = `./demo/${flavour}/history-limit.html`;

  test.describe(`History limit demo [${flavour}]`, () => {
    test("first tab explains, the demos are in the other tabs, the open tab is in the url", async ({ page }) => {
      await page.goto(url);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("History limit demo");
      await expect(page.locator("alert-box")).toHaveCount(2);
      await expect(page.locator('alert-box[type="warning"]')).toContainText("100 changes in 10 seconds");
      await expect(page.locator('alert-box[type="important"]')).toContainText("fastChanging");
      await expect(page.getByTestId("demo-normal").getByTestId("text")).toBeHidden();

      await page.getByTestId("tab-1").click();
      await expectQuery(page, { tab: "1" });
      await expect(page.getByTestId("demo-normal").getByTestId("text")).toBeVisible();
      await expect(page.locator('alert-box[type="warning"]')).toBeHidden();

      await page.getByTestId("tab-2").click();
      await expectQuery(page, { tab: "2" });
      await expect(page.getByTestId("demo-fast").getByTestId("text")).toBeVisible();
      await expect(page.getByTestId("demo-normal").getByTestId("text")).toBeHidden();

      await page.goBack();
      await expect(page.getByTestId("demo-normal").getByTestId("text")).toBeVisible();
      await page.goBack();
      await expect(page.locator('alert-box[type="warning"]')).toBeVisible();
    });

    for (const { mode, tab, text, counter } of demos) {
      const demo = (page: Page) => page.getByTestId(`demo-${mode}`);

      test(`${mode}: typing goes to the url, all four numbers agree`, async ({ page }) => {
        await page.goto(`${url}?tab=${tab}`);
        await demo(page).getByTestId("text").pressSequentially("hello");
        await expectQuery(page, { tab, [text]: "hello" });
        await expect
          .poll(async () => (await stats(demo(page)))?.typing)
          .toEqual({
            "characters typed (input events)": 5,
            "characters in the field": 5,
            "characters in the state (the library)": 5,
            "characters in the address bar": 5,
          });
        const numbers = await stats(demo(page));
        expect(numbers["the browser refused to change the url"]).toBe("0 times");
        expect(numbers["the library keeps a change to write it later"]).toBe("no");
      });

      test(`${mode}: automatic test calls setParam until stopped`, async ({ page }) => {
        await page.goto(`${url}?tab=${tab}`);
        await demo(page).getByTestId("rate").selectOption("50");
        await demo(page).getByTestId("auto-start").click();
        await expect
          .poll(async () => (await stats(demo(page)))["automatic test"]["calls of setParam so far"])
          .toBeGreaterThan(20);
        await demo(page).getByTestId("auto-stop").click();
        await expect.poll(async () => (await stats(demo(page)))["automatic test"].status).toBe("stopped");

        const after = (await stats(demo(page)))["automatic test"];
        expect(Number(new URL(page.url()).searchParams.get(counter))).toBe(after["calls of setParam so far"]);
        expect(after["counter in the state (the library)"]).toBe(after["calls of setParam so far"]);
        expect(after["first refused change"]).toBe("none yet");
      });

      test(`${mode}: the declaration is in a tab next to the numbers`, async ({ page }) => {
        await page.goto(`${url}?tab=${tab}`);
        await expect(demo(page).getByTestId("stats")).toBeVisible();
        await demo(page).getByTestId("declaration-tab").click();
        await expect(demo(page).getByTestId("declaration")).toBeVisible();
        await expect(demo(page).getByTestId("stats")).toBeHidden();

        const code = await editorValue(demo(page).getByTestId("declaration"));
        expect(code).toContain(flavour === "react" ? "createUseQueryParams({" : "createLocationStore(qp)");
        expect(code).toContain(`key: "${text}"`);
        expect(code.includes("fastChanging: true")).toBe(mode === "fast");

        // the nested tab is in the url too, next to the tab of the page
        await expectQuery(page, { tab, v: "1" });

        // so the other flavour opens the same tabs
        await page.getByTestId("other-flavour").click();
        await expect(page).toHaveURL(new RegExp(`/demo/${other(flavour)}/history-limit\\.html\\?tab=${tab}&v=1`));
        await expect(demo(page).getByTestId("declaration")).toBeVisible();
        expect(await editorValue(demo(page).getByTestId("declaration"))).toContain(
          other(flavour) === "react" ? "createUseQueryParams({" : "createLocationStore(qp)",
        );

        await demo(page).getByTestId("numbers-tab").click();
        await expectQuery(page, { tab });
      });
    }
  });
}
