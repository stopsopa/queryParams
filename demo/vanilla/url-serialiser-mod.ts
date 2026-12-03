import createQueryParams from "../../queryparams/core/queryParams.ts";
import createLocationStore, { navigate, onLocationChange } from "../../queryparams/core/locationStore.ts";

import gitHubSourceUrl from "./gitHubSourceUrl.ts";

const radioOptions = ["radio1", "radio2", "radio3"] as const;
type RadioOptionType = (typeof radioOptions)[number];

const selectOptions = ["item1", "item2", "item3", "item4"] as const;
type SingleOptionType = (typeof selectOptions)[number];

/**
 * Let's define parameters names and their keys to represent them in URL
 * (getParam - keep it as short as possible, urls have limited length and
 * shorter url is easier to read and share)
 * And also default values, encoding and decoding functions
 */
const qp = createQueryParams(
  {
    text: {
      default: "",
      getParam: "t",
      encode: (value: string) => value,
      decode: (value: string) => value,
    },
    radio: {
      default: radioOptions[0] as RadioOptionType,
      getParam: "r",
      encode: (value: RadioOptionType) => value,
      decode: (value: string) => value as RadioOptionType,
    },
    multiSelect: {
      default: [] as SingleOptionType[],
      getParam: "m",
      // list is serialised as comma separated values:  ?m-1=item2,item3
      // (good when a value can't contain a comma, like here - only known options are accepted back)
      //
      // JSON.stringify() would work as well, for any content, but the url gets ugly:
      //   ?m-1=%5B%22item2%22,%22item3%22%5D
      //
      // encode: (value) => JSON.stringify(value),
      // decode: (value) => {
      //   try {
      //     return JSON.parse(value);
      //   } catch {
      //     return [];
      //   }
      // },
      encode: (value: SingleOptionType[]) => value.join(","),
      decode: (value: string) => selectOptions.filter((option) => value.split(",").includes(option)),
    },
    checkboxA: {
      default: false,
      getParam: "c1",
      encode: (value: boolean) => (value ? "1" : "0"),
      decode: (value: string) => value === "1",
    },
    checkboxB: {
      default: true,
      getParam: "c2",
      encode: (value: boolean) => (value ? "1" : "0"),
      decode: (value: string) => value === "1",
    },
  },
  // final key in the url for component with index i: t-1, r-1, m-1, c1-1, c2-1
  (key, i: number) => `${key}-${i}`,
);

const template = document.querySelector<HTMLTemplateElement>("#item-template")!;
const items = document.querySelector<HTMLElement>("#items")!;
const listElement = document.querySelector<HTMLElement>('[data-testid="list"]')!;
const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href = gitHubSourceUrl(
  "demo/vanilla/url-serialiser-mod.ts",
);

// ─── one instance of the component, bound to its own slice of the url ────────

function createItem(i: number) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = template.innerHTML.replaceAll("__i__", String(i));
  const element = wrapper.firstElementChild as HTMLElement;

  const text = element.querySelector<HTMLInputElement>('[data-testid="text"]')!;
  const radios = Array.from(element.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
  const multi = Array.from(element.querySelectorAll<HTMLInputElement>("input[data-multi]"));
  const checkboxA = element.querySelector<HTMLInputElement>('[data-testid="checkboxA"]')!;
  const checkboxB = element.querySelector<HTMLInputElement>('[data-testid="checkboxB"]')!;
  const dump = element.querySelector<HTMLElement & { value: string }>('[data-testid="dump"]')!; // read only <ace-editor>

  // store governs only t-i, r-i, m-i, c1-i, c2-i - subscribe() fires only when one of them changes
  const store = createLocationStore(qp, i);

  function render() {
    const params = store.getParams();

    console.log(`render item ${i} >${store.getSearchParams()}<`);

    if (text.value !== params.text) {
      text.value = params.text;
    }
    radios.forEach((radio) => (radio.checked = radio.value === params.radio));
    multi.forEach((checkbox) => (checkbox.checked = params.multiSelect.includes(checkbox.value as SingleOptionType)));
    checkboxA.checked = params.checkboxA;
    checkboxB.checked = params.checkboxB;

    dump.value = JSON.stringify({ params, path: store.getSearchParams().toString() }, null, 2);
  }

  store.subscribe(render);

  render();

  // Enter in the text input would submit the form: the browser would reload the page with the url
  // built from the fields which have "name" (?radio-1=radio1), erasing our state
  element.querySelector("form")!.addEventListener("submit", (event) => event.preventDefault());

  text.addEventListener("input", () => store.setParam("text", text.value));

  radios.forEach((radio) =>
    radio.addEventListener("change", () => store.setParam("radio", radio.value as RadioOptionType)),
  );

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

  element.querySelector<HTMLElement>('[data-testid="reconfigure"]')!.addEventListener("click", () => {
    // all of these changes in one go - one url change, one render
    if (store.getParams().radio === "radio2") {
      store.setParams({
        text: `text-${i} second state`,
        radio: "radio3",
        multiSelect: [selectOptions[1], selectOptions[selectOptions.length - 2]],
        checkboxA: true,
        checkboxB: false,
      });
      return;
    }
    store.setParams({
      text: `text-${i}`,
      radio: "radio2",
      multiSelect: [selectOptions[0], selectOptions[selectOptions.length - 1]],
      checkboxA: false,
      checkboxB: true,
    });
  });

  element.querySelector<HTMLElement>('[data-testid="delete"]')!.addEventListener("click", () => {
    // everything except the keys belonging to index i
    navigate(qp.remove(window.location.search, i));
  });

  return {
    element,
    destroy() {
      store.destroy();
      element.remove();
    },
  };
}

// ─── parent: list of instances is derived from the url ───────────────────────

const mounted = new Map<number, ReturnType<typeof createItem>>();

function getList(): number[] {
  const indexes = new Set<number>();
  new URLSearchParams(window.location.search).forEach((_, key) => {
    const match = key.match(/-(\d+)$/);
    if (match) {
      indexes.add(parseInt(match[1], 10));
    }
  });
  return Array.from(indexes).sort((a, b) => a - b);
}

function renderList() {
  const list = getList();

  mounted.forEach((item, i) => {
    if (!list.includes(i)) {
      item.destroy();
      mounted.delete(i);
    }
  });

  list.forEach((i) => {
    if (!mounted.has(i)) {
      const item = createItem(i);
      mounted.set(i, item);
      // keep the DOM in the order of indexes
      const next = list.find((n) => n > i && mounted.has(n));
      items.insertBefore(item.element, next === undefined ? null : mounted.get(next)!.element);
    }
  });

  listElement.textContent = list.join(", ");
  otherFlavour.href = `../react/url-serialiser-mod.html${window.location.search}`;
}

onLocationChange(renderList);

renderList();

document.querySelector('[data-testid="add"]')!.addEventListener("click", () => {
  const list = getList();
  const nextIndex = list.length > 0 ? Math.max(...list) + 1 : 1;
  const next = new URLSearchParams(window.location.search);
  next.set(`t-${nextIndex}`, "");
  navigate(next);
});
