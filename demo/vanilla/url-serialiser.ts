import createQueryParams from "../../queryparams/core/queryParams.ts";
import createLocationStore from "../../queryparams/core/locationStore.ts";

import gitHubSourceUrl from "./gitHubSourceUrl.ts";

const selectOptions = ["item1", "item2", "item3", "item4"];

/**
 * Parameters stored in the url. Each one has: default value (it also defines the type),
 * key in the url (getParam - keep it as short as possible, urls have limited length and
 * shorter url is easier to read and share), encoder to url and decoder from url.
 */
const qp = createQueryParams({
  text: {
    default: "",
    getParam: "t",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  radio: {
    default: "option1",
    getParam: "r",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  multiSelect: {
    default: [] as string[],
    getParam: "m",
    // list is serialised as comma separated values:  ?m=item2,item3
    // (good when a value can't contain a comma, like here - only known options are accepted back)
    //
    // JSON.stringify() would work as well, for any content, but the url gets ugly:
    //   ?m=%5B%22item2%22,%22item3%22%5D
    //
    // encode: (value) => JSON.stringify(value),
    // decode: (value) => {
    //   try {
    //     return JSON.parse(value);
    //   } catch {
    //     return [];
    //   }
    // },
    encode: (value: string[]) => value.join(","),
    decode: (value: string) => selectOptions.filter((option) => value.split(",").includes(option)),
  },
  checkboxA: {
    default: false,
    getParam: "c1",
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
  checkboxB: {
    default: true,
    getParam: "c2",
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
const dump = document.querySelector<HTMLElement & { value: string }>('[data-testid="dump"]')!; // read only <ace-editor>
const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href = gitHubSourceUrl(
  "demo/vanilla/url-serialiser.ts",
);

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

  dump.value = JSON.stringify({ params, diff: store.getDiff() }, null, 2);
  otherFlavour.href = `../react/url-serialiser.html${window.location.search}`;
}

store.subscribe(render);

render();

// Enter in the text input would submit the form: the browser would reload the page with the url
// built from the fields which have "name" (?radio=option1), erasing our state
document.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());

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
