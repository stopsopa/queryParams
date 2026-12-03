import createQueryParams from "../../queryparams/core/queryParams.ts";
import createLocationStore from "../../queryparams/core/locationStore.ts";

import sourceUrl from "./sourceUrl.ts";

const selectOptions = ["item1", "item2", "item3", "item4"];

/**
 * Parameters stored in the url: name in the url = name of the key here.
 * Each one has: default value (it also defines the type), encoder to url and decoder from url.
 */
const qp = createQueryParams({
  text: {
    default: "",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  radio: {
    default: "option1",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  multiSelect: {
    default: [] as string[],
    encode: (value: string[]) => JSON.stringify(value),
    decode: (value: string): string[] => {
      try {
        return JSON.parse(value);
      } catch {
        return [];
      }
    },
  },
  checkboxA: {
    default: false,
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
  checkboxB: {
    default: true,
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
});

// the url of the page is the state: store reads from it and writes to it (history.replaceState)
const store = createLocationStore(qp);

const text = document.querySelector<HTMLInputElement>('[data-testid="text"]')!;
const radios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="radio"]'));
const multi = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-multi]"));
const checkboxA = document.querySelector<HTMLInputElement>('[data-testid="checkboxA"]')!;
const checkboxB = document.querySelector<HTMLInputElement>('[data-testid="checkboxB"]')!;
const dump = document.querySelector<HTMLElement>('[data-testid="dump"]')!;
const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href = sourceUrl("demo/vanilla/url-serialiser.ts");

// url -> controls
function render() {
  const params = store.getParams();

  if (text.value !== params.text) {
    text.value = params.text;
  }
  radios.forEach((radio) => (radio.checked = radio.value === params.radio));
  multi.forEach((checkbox) => (checkbox.checked = params.multiSelect.includes(checkbox.value)));
  checkboxA.checked = params.checkboxA;
  checkboxB.checked = params.checkboxB;

  dump.textContent = JSON.stringify({ params, diff: store.getDiff() }, null, 2);
  otherFlavour.href = `../react/url-serialiser.html${window.location.search}`;
}

store.subscribe(render);

render();

// controls -> url
text.addEventListener("input", () => store.setParam("text", text.value));

radios.forEach((radio) => radio.addEventListener("change", () => store.setParam("radio", radio.value)));

multi.forEach((checkbox) =>
  checkbox.addEventListener("change", () => {
    const checked = multi.filter((c) => c.checked).map((c) => c.value);
    store.setParam(
      "multiSelect",
      selectOptions.filter((o) => checked.includes(o)),
    );
  }),
);

checkboxA.addEventListener("change", () => store.setParam("checkboxA", checkboxA.checked));

checkboxB.addEventListener("change", () => store.setParam("checkboxB", checkboxB.checked));

document.querySelector<HTMLElement>('[data-testid="reconfigure"]')!.addEventListener("click", () =>
  // many params, one url change
  store.setParams({
    text: "reconfigured",
    radio: "option3",
    multiSelect: ["item2", "item4"],
    checkboxA: true,
    checkboxB: false,
  }),
);

document.querySelector<HTMLElement>('[data-testid="reset"]')!.addEventListener("click", () =>
  // null = back to default = key removed from the url
  store.setParams({ text: null, radio: null, multiSelect: null, checkboxA: null, checkboxB: null }),
);
