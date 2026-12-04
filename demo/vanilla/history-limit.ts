import { createQueryParams } from "../../queryparams/core/queryParams.ts";
import { createLocationStore } from "../../queryparams/core/locationStore.ts";

import githubSourceUrl from "./githubSourceUrl.ts";
import {
  countTyped,
  declaration,
  defaultRate,
  historyLimitConfig,
  modes,
  paramsOf,
  report,
  startAutoTest,
  statsStore,
  stopAutoTest,
} from "./historyLimit.ts";

import type { Mode } from "./historyLimit.ts";

// vanilla-tabs is loaded in history-limit.html (window.vanillaTabs)
declare const vanillaTabs: { activeByIndex: (element: Element, index: number) => void };

/**
 * Demonstration of the limit of url changes in Safari - see the two boxes in the first tab.
 * Numbers and the automatic test are in historyLimit.ts, shared with the React flavour.
 *
 * The demo is on the page twice (tabs 2 and 3): with params defined as usual, and with the same
 * params defined with fastChanging: true. One store serves both.
 */
const qp = createQueryParams(historyLimitConfig);

const store = createLocationStore(qp);

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href = githubSourceUrl(
  "demo/vanilla/history-limit.ts",
);

const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

// ─── one demo (called twice: "normal" and "fast") ────────────────────────────

function bind(mode: Mode) {
  const names = paramsOf[mode];
  const panel = document.querySelector<HTMLElement>(`[data-testid="demo-${mode}"]`)!;
  const find = <T extends HTMLElement>(testid: string) => panel.querySelector<T>(`[data-testid="${testid}"]`)!;

  const text = find<HTMLTextAreaElement>("text");
  const rate = find<HTMLSelectElement>("rate");
  const stats = find<HTMLElement & { value: string }>("stats"); // read only <ace-editor>

  find<HTMLElement & { value: string }>("declaration").value = declaration.vanilla(mode);

  panel.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());

  const state = () => {
    const params = store.getParams();
    return { text: params[names.text], counter: params[names.counter] };
  };

  function showNumbers() {
    stats.value = JSON.stringify(report(statsStore.get(), mode, text.value, state()), null, 2);
  }

  // state -> field.
  // "normal": when the browser refuses a change the state does not change and this does nothing:
  //           the field keeps what was typed, the url stays behind.
  // "fast":   the state always has what was typed, the address bar catches up a moment later.
  function render() {
    if (text.value !== state().text) {
      text.value = state().text;
    }
    showNumbers();
  }

  // field -> state
  text.addEventListener("input", () => {
    countTyped(mode);
    store.setParam(names.text, text.value);
    showNumbers();
  });

  find("auto-start").addEventListener("click", () =>
    startAutoTest(mode, Number(rate.value) || defaultRate, (n) => store.setParam(names.counter, n)),
  );

  find("auto-stop").addEventListener("click", () => stopAutoTest());

  statsStore.subscribe(showNumbers);

  return render;
}

const renders = modes.map(bind);

// ─── the open tab is in the url ──────────────────────────────────────────────

const tabs = document.querySelector<HTMLElement>("#tabs")!;

// nested tabs "numbers / declaration", one in each demo
const views: Element[] = Array.from(tabs.querySelectorAll("[data-vanilla-tabs]"));

// user opened a tab -> url
tabs.addEventListener("vanilla-tabs:change", (event) => {
  const { parent, index } = (event as CustomEvent<{ parent: Element; index: number }>).detail;
  if (parent === tabs) {
    store.setParam("tab", index);
  } else if (views.includes(parent)) {
    // one of the nested tabs (numbers / declaration): the same one is opened in both demos
    store.setParam("view", index);
  }
});

function render() {
  // url -> tab (page load, back / forward)
  vanillaTabs.activeByIndex(tabs, store.getParams().tab);
  views.forEach((view) => vanillaTabs.activeByIndex(view, store.getParams().view));
  renders.forEach((each) => each());
  // the same tabs (and texts) in the other flavour
  otherFlavour.href = `../react/history-limit.html${window.location.search}`;
}

store.subscribe(render);

render();
