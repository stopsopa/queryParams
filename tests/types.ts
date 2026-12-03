/**
 * Type level tests of the library. Nothing here is executed: the file only has to pass the
 * typecheck (xx type / pnpm typecheck). Every "@ts-expect-error" line is a mistake which HAS TO be
 * reported by TypeScript - if it stops being an error, the typecheck fails on that comment.
 */
import createQueryParams from "../queryparams/core/queryParams.ts";
import createLocationStore, { createHashLocation, createMemoryLocation } from "../queryparams/core/locationStore.ts";
import { createUseQueryParams } from "../queryparams/react/useQueryParams.ts";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

function assertType<T extends true>(): T | void {}

// one config, no annotations on encode / decode, used by every flavour
const config = {
  text: { default: "", getParam: "t", encode: (value: string) => value, decode: (value: string) => value },
};
void config;

// values which come out of the library are read only (ReadonlyValues)
type Expected = {
  readonly text: string;
  readonly page: number;
  readonly tags: readonly string[];
  readonly open: boolean;
};

// ─── types come from "default" only, also when decode returns any (JSON.parse) ─────────────────

const qp = createQueryParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  page: { default: 1, encode: (value) => String(value), decode: (value) => Number(value) },
  tags: { default: [] as string[], encode: (value) => JSON.stringify(value), decode: (value) => JSON.parse(value) },
  open: { default: false, encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

assertType<Equal<ReturnType<typeof qp.decode>, Expected>>();

qp.apply("", { text: "a", page: 2, tags: ["a"], open: true });
qp.apply("", { text: null });
// @ts-expect-error wrong type of the value
qp.apply("", { page: "2" });
// @ts-expect-error unknown param
qp.apply("", { nope: 1 });

createQueryParams({
  // @ts-expect-error decode has to return the type of default
  page: { default: 1, encode: (value) => String(value), decode: (value) => value },
});

// ─── without key function: no ctx ──────────────────────────────────────────────────────────────

qp.decode("");
qp.urlKeys();
// @ts-expect-error there is no key function, so no ctx
qp.decode("", 1);

const store = createLocationStore(qp);
assertType<Equal<ReturnType<typeof store.getParams>, Expected>>();
store.setParam("page", 2);
store.setParam("page", null);
store.remove();
// @ts-expect-error wrong type of the value
store.setParam("page", "2");
// @ts-expect-error there is no key function, so no ctx
createLocationStore(qp, 1);

// ─── with key function: ctx is required everywhere ─────────────────────────────────────────────

const indexed = createQueryParams(
  { text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value } },
  (key, i: number) => `${key}-${i}`,
);

indexed.decode("", 1);
indexed.apply("", { text: "a" }, 1);
indexed.urlKey("text", 1);
// @ts-expect-error ctx is missing - it would produce "t-undefined"
indexed.decode("");
// @ts-expect-error ctx is missing
indexed.apply("", { text: "a" });
// @ts-expect-error ctx is missing
indexed.urlKeys();
// @ts-expect-error wrong type of ctx
indexed.decode("", "1");

createLocationStore(indexed, 1);
// @ts-expect-error ctx is missing
createLocationStore(indexed);

// ─── location: where the query string lives ───────────────────────────────────────────────────

createQueryParams({ text: { default: "", encode: (value) => value, decode: (value) => value } }, undefined, {
  location: createMemoryLocation("?text=a"),
  onError: console.warn,
});
createUseQueryParams(
  { text: { default: "", encode: (value) => value, decode: (value) => value } },
  (key, i: number) => `${key}-${i}`,
  { location: createHashLocation() },
);
createQueryParams({ text: { default: "", encode: (value) => value, decode: (value) => value } }, undefined, {
  // any object of that shape
  location: { getSearch: () => "", setSearch: () => {}, subscribe: () => () => {} },
});
createQueryParams({ text: { default: "", encode: (value) => value, decode: (value) => value } }, undefined, {
  // @ts-expect-error not a location
  location: { getSearch: () => "" },
});

// ─── React: createUseQueryParams ───────────────────────────────────────────────────────────────

const plain = createUseQueryParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  tags: { default: [] as string[], encode: (value) => JSON.stringify(value), decode: (value) => JSON.parse(value) },
  open: { default: false, encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

export function usePlain() {
  const { params, diff, searchParams, setParam, setParams, remove } = plain.useQueryParams();
  assertType<
    Equal<typeof params, { readonly text: string; readonly tags: readonly string[]; readonly open: boolean }>
  >();
  assertType<
    Equal<typeof diff, { readonly text?: string; readonly tags?: readonly string[]; readonly open?: boolean }>
  >();
  void [params, diff];
  searchParams.get("t");
  setParam("text", "a");
  setParam("text", null);
  setParams({ tags: ["a"], open: null });
  remove();
  // @ts-expect-error wrong type of the value
  setParam("text", 1);
  // @ts-expect-error unknown param
  setParam("nope", 1);
  // @ts-expect-error there is no key function, so no ctx
  plain.useQueryParams(1);
  // pure functions for the same config
  plain.qp.apply("", { text: "a" });

  // ─── decoded values are shared, so they are read only ───
  params.tags.includes("a");
  // @ts-expect-error changing the array in place would not be written to the url
  params.tags.push("x");
  // @ts-expect-error the same for a property
  params.text = "x";
  // the way to change: a new value. A value taken from params can be given back as it is
  setParam("tags", [...params.tags, "x"]);
  setParam("tags", params.tags);
  setParams({ tags: params.tags.filter((tag) => tag !== "a") });
  plain.qp.apply("", { tags: params.tags });
}

// read only all the way down: objects in arrays, Map, Set. Date stays a Date
const nested = createQueryParams({
  list: {
    default: [] as { id: number; names: string[] }[],
    encode: (value) => JSON.stringify(value),
    decode: (value) => JSON.parse(value),
  },
  set: {
    default: new Set<string>(),
    encode: (value) => [...value].join(","),
    decode: (value) => new Set(value.split(",")),
  },
  map: { default: new Map<string, number[]>(), encode: () => "", decode: () => new Map() },
  date: { default: new Date(0), encode: (value) => value.toISOString(), decode: (value) => new Date(value) },
});

const nestedValues = nested.decode("");
nestedValues.list[0]?.names.includes("a");
nestedValues.set.has("a");
nestedValues.date.getTime();
// @ts-expect-error read only
nestedValues.list.push({ id: 1, names: [] });
// @ts-expect-error read only
nestedValues.list[0].id = 2;
// @ts-expect-error read only
nestedValues.list[0].names.push("a");
// @ts-expect-error read only
nestedValues.set.add("a");
// @ts-expect-error read only
nestedValues.map.get("a")?.push(1);
// @ts-expect-error read only
nestedValues.map.set("a", []);
nested.apply("", { list: nestedValues.list, set: nestedValues.set, map: nestedValues.map, date: nestedValues.date });

const repeated = createUseQueryParams(
  { text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value } },
  (key, i: number) => `${key}-${i}`,
);

export function useRepeated() {
  repeated.useQueryParams(1);
  // @ts-expect-error ctx is missing
  repeated.useQueryParams();
  // @ts-expect-error wrong type of ctx
  repeated.useQueryParams("1");
  repeated.qp.remove("", 1);
  // @ts-expect-error ctx is missing
  repeated.qp.remove("");
}
