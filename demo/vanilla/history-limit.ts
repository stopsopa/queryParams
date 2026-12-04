import { createQueryParams } from "../../queryparams/core/queryParams.ts";
import { createLocationStore } from "../../queryparams/core/locationStore.ts";

import githubSourceUrl from "./githubSourceUrl.ts";
import {
  countTyped,
  defaultRate,
  historyLimitConfig,
  report,
  startAutoTest,
  statsStore,
  stopAutoTest,
} from "./historyLimit.ts";

// vanilla-tabs is loaded in history-limit.html (window.vanillaTabs)
declare const vanillaTabs: { activeByIndex: (element: Element, index: number) => void };

/**
 * Demonstration of the limit of url changes in Safari - see the two boxes on the top of the page.
 * Numbers and the automatic test are in historyLimit.ts, shared with the React flavour.
 */
const qp = createQueryParams(historyLimitConfig);

const store = createLocationStore(qp);

const text = document.querySelector<HTMLTextAreaElement>('[data-testid="text"]')!;
const rate = document.querySelector<HTMLSelectElement>('[data-testid="rate"]')!;
const stats = document.querySelector<HTMLElement & { value: string }>('[data-testid="stats"]')!; // read only <ace-editor>
const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href = githubSourceUrl(
  "demo/vanilla/history-limit.ts",
);

document.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());

function showNumbers() {
  stats.value = JSON.stringify(report(statsStore.get(), text.value, store.getParams().text), null, 2);
  otherFlavour.href = `../react/history-limit.html?tab=${store.getParams().tab}`;
}

// url -> field. When the browser refuses a change, the url does not change and this is not called:
// the field keeps what was typed, the url stays behind.
store.subscribe((params) => {
  showTab();
  if (text.value !== params.text) {
    text.value = params.text;
  }
  showNumbers();
});

statsStore.subscribe(showNumbers);

// ─── the open tab is in the url ──────────────────────────────────────────────

const tabs = document.querySelector<HTMLElement>("#tabs")!;

// user opened a tab -> url
tabs.addEventListener("vanilla-tabs:change", (event) => {
  const { parent, index } = (event as CustomEvent<{ parent: Element; index: number }>).detail;
  if (parent === tabs) {
    store.setParam("tab", index);
  }
});

// url -> tab (page load, back / forward)
const showTab = () => vanillaTabs.activeByIndex(tabs, store.getParams().tab);

showTab();

text.value = store.getParams().text;

showNumbers();

// field -> url
text.addEventListener("input", () => {
  countTyped();
  store.setParam("text", text.value);
  showNumbers();
});

document
  .querySelector('[data-testid="auto-start"]')!
  .addEventListener("click", () =>
    startAutoTest(Number(rate.value) || defaultRate, (n) => store.setParam("counter", n)),
  );

document.querySelector('[data-testid="auto-stop"]')!.addEventListener("click", () => stopAutoTest());
