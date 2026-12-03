import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** both flavours have to behave exactly the same - every spec runs for each of them */
export const flavours = ["react", "vanilla"] as const;

export type Flavour = (typeof flavours)[number];

export const other = (flavour: Flavour): Flavour => (flavour === "react" ? "vanilla" : "react");

/** decoded query string of the current page as plain object */
export function query(page: Page): Record<string, string> {
  return Object.fromEntries(new URL(page.url()).searchParams);
}

export async function expectQuery(page: Page, expected: Record<string, string>) {
  await expect.poll(() => query(page)).toEqual(expected);
}

/** content of the <pre data-testid="dump"> of given item parsed as json */
export async function expectDump(item: Locator, expected: unknown) {
  await expect.poll(async () => JSON.parse((await item.getByTestId("dump").textContent()) || "null")).toEqual(expected);
}
