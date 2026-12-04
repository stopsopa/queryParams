// @ts-check
/**
 * A JavaScript project using the transpiled library (core/*.js). Nothing here is executed: the file
 * only has to pass the typecheck (xx type), which proves that the generated core/*.d.ts files give
 * such a project the real types. Every "@ts-expect-error" line HAS TO be an error.
 */
import { createQueryParams } from "../queryparams/core/queryParams.js";
import { createLocationStore, createMemoryLocation, navigate } from "../queryparams/core/locationStore.js";

const location = createMemoryLocation("?t=abc");

const qp = createQueryParams(
  {
    text: { default: "", key: "t", encode: (value) => value, decode: (value) => value },
    page: { default: 1, key: "p", history: "push", encode: (value) => String(value), decode: (value) => Number(value) },
    tags: {
      default: /** @type {string[]} */ ([]),
      key: "g",
      encode: (value) => value.join(","),
      decode: (value) => value.split(","),
    },
  },
  undefined,
  { location },
);

const store = createLocationStore(qp);

/** @type {string} */
const text = store.getParams().text;
/** @type {number} */
const page = store.getParams().page;
/** @type {readonly string[]} */
const tags = store.getParams().tags;

void [text, page, tags];

store.setParam("page", 2);
store.setParams({ text: "abc", tags: ["a"] });
store.subscribe((params) => params.text.toUpperCase());
navigate(qp.apply("", { text: "abc" }));

// @ts-expect-error page is a number
store.setParam("page", "2");
// @ts-expect-error unknown param
store.setParam("nope", 1);
// @ts-expect-error decoded values are read only
store.getParams().tags.push("x");
// @ts-expect-error no key function, so no ctx
qp.decode("", 1);

const indexed = createQueryParams(
  { text: { default: "", key: "t", encode: (value) => value, decode: (value) => value } },
  /** @param {string} key @param {number} i */ (key, i) => `${key}-${i}`,
);

createLocationStore(indexed, 1);
// @ts-expect-error ctx is required with a key function
createLocationStore(indexed);
