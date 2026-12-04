import { createQueryParams } from "../../queryparams/core/queryParams.ts";
import { createLocationStore } from "../../queryparams/core/locationStore.ts";

import githubSourceUrl from "./githubSourceUrl.ts";
import { code, dump, nullResetConfig, verdict } from "./nullReset.ts";

import type { Name, NamedPriority, NullablePriority } from "./nullReset.ts";

// vanilla-tabs is loaded in null-reset.html (window.vanillaTabs)
declare const vanillaTabs: { activeByIndex: (element: Element, index: number) => void };

/**
 * Demonstration of "null given to a setter means: back to the default" - see the two boxes on the
 * top of the page. The config (three variants of the same filter) is in nullReset.ts.
 */
const qp = createQueryParams(nullResetConfig);

const store = createLocationStore(qp);

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href =
  githubSourceUrl("demo/vanilla/null-reset.ts");

const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

// ─── one filter ──────────────────────────────────────────────────────────────

/** what the last click asked for, per filter. undefined = nothing clicked yet */
const asked: Partial<Record<Name, unknown>> = {};

function bind(name: Name) {
  const form = document.querySelector<HTMLFormElement>(`[data-picker="${name}"]`)!;
  const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
  const box = form.querySelector<HTMLElement>("alert-box")!;
  const data = document.querySelector<HTMLElement & { value: string }>(`[data-testid="${name}-dump"]`)!; // read only <ace-editor>

  document.querySelector<HTMLElement & { value: string }>(`[data-code="${name}"]`)!.value = code[name];

  form.addEventListener("submit", (event) => event.preventDefault());

  // value of a radio -> value in the code: the radio "no priority" of the nullable variants has value=""
  const fromRadio = (value: string) => (value === "" ? null : value);

  radios.forEach((radio) =>
    radio.addEventListener("change", () => {
      const value = fromRadio(radio.value);
      asked[name] = value;
      // THE LINE THIS PAGE IS ABOUT: for the "problem" filter value can be null
      if (name === "ownValue") {
        store.setParam(name, value as NamedPriority);
      } else {
        store.setParam(name, value as NullablePriority);
      }
      render();
    }),
  );

  function render() {
    const state = store.getParams()[name];

    // state -> radios. This is what puts the selection back to "high" in the tab with the problem.
    radios.forEach((radio) => (radio.checked = fromRadio(radio.value) === state));

    const result = verdict(asked[name], state);
    box.setAttribute("type", result.ok ? "tip" : "caution");
    box.setAttribute("alert", result.title);
    box.textContent = result.text;

    // raw data of the component as json: the last call, what is in the url, what the state is
    const inUrl = store.getSearchParams().get(qp.urlKey(name));
    data.value = JSON.stringify(dump(name, asked[name], state, inUrl), null, 2);
  }

  return render;
}

const renders = [bind("problem"), bind("ownValue"), bind("nullDefault")];

document.querySelector('[data-testid="ownValue-reset"]')!.addEventListener("click", () => {
  asked.ownValue = "high"; // that is what a reset should give
  store.setParam("ownValue", null); // null = back to the default
});

// ─── the open tab is in the url ──────────────────────────────────────────────

const tabs = document.querySelector<HTMLElement>("#tabs")!;

// user opened a tab -> url (history: "push", so the back button returns to the previous tab)
tabs.addEventListener("vanilla-tabs:change", (event) => {
  const { parent, index } = (event as CustomEvent<{ parent: Element; index: number }>).detail;
  if (parent === tabs) {
    store.setParam("tab", index);
  }
});

function render() {
  renders.forEach((each) => each());
  // url -> tab (page load, back / forward)
  vanillaTabs.activeByIndex(tabs, store.getParams().tab);
  otherFlavour.href = `../react/null-reset.html${window.location.search}`;
}

store.subscribe(render);

render();
