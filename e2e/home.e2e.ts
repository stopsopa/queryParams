import { test, expect } from "@playwright/test";

const links = {
  "react-url-serialiser": "UrlSerialiser Demo",
  "vanilla-url-serialiser": "UrlSerialiser Demo",
  "react-url-serialiser-mod": "UrlSerialiser Mod Demo",
  "vanilla-url-serialiser-mod": "UrlSerialiser Mod Demo",
};

for (const [testid, title] of Object.entries(links)) {
  test(`homepage link ${testid}`, async ({ page }) => {
    await page.goto("./");
    await page.getByTestId(testid).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByTestId("off")).toBeVisible();
  });
}

test("library is published as it is", async ({ request }) => {
  for (const file of ["SKILL.md", "core/queryParams.js", "core/queryParams.ts", "react/modURLSearchParams.ts"]) {
    expect((await request.get(`./queryparams/${file}`)).status(), file).toBe(200);
  }
});
