import { test, expect } from "@playwright/test";

const links = {
  "react-url-serialiser": "UrlSerialiser Demo",
  "vanilla-url-serialiser": "UrlSerialiser Demo",
  "react-url-serialiser-mod": "UrlSerialiser Mod Demo",
  "vanilla-url-serialiser-mod": "UrlSerialiser Mod Demo",
  "react-lz-string": "LZ-String Demo",
  "vanilla-lz-string": "LZ-String Demo",
  "react-history-limit": "History limit demo",
  "vanilla-history-limit": "History limit demo",
  "react-null-reset": "Null and reset demo",
  "vanilla-null-reset": "Null and reset demo",
};

for (const [testid, title] of Object.entries(links)) {
  test(`homepage link ${testid}`, async ({ page }) => {
    await page.goto("./");
    await page.getByTestId(testid).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByTestId("off")).toBeVisible();
  });
}

test("env vars from .env reach the browser in both flavours", async ({ page }) => {
  // playwright.config.ts loaded the same .env
  const prefix = `${process.env.PUBLIC_GITHUB_URL}/blob/${process.env.PUBLIC_GITHUB_BRANCH}/demo/`;
  for (const [flavour, file] of [
    ["react", "UrlSerialiser.tsx"],
    ["vanilla", "url-serialiser.ts"],
  ]) {
    await page.goto(`./demo/${flavour}/url-serialiser.html`);
    await expect(page.getByTestId("source")).toHaveAttribute("href", `${prefix}${flavour}/${file}`);
  }
  expect(
    await page.evaluate(() => Object.keys((window as unknown as { process: { env: object } }).process.env)),
  ).toEqual(["PROJECT_NAME", "PUBLIC_GITHUB_BRANCH", "PUBLIC_GITHUB_URL"]);
});

test("library is published as it is", async ({ request }) => {
  for (const file of ["SKILL.md", "core/queryParams.js", "core/queryParams.ts", "react/useQueryParams.ts"]) {
    const response = await request.get(`./queryparams/${file}`);
    expect(response.status(), file).toBe(200);
    // "vite preview" answers with index.html for a path which does not exist - that is not the file
    expect(await response.text(), file).not.toMatch(/^\s*<!doctype html>/i);
  }
});
