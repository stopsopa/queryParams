/**
 * Type level tests of the library. Nothing here is executed: the file only has to pass the
 * typecheck (xx type / pnpm typecheck). Every "@ts-expect-error" line is a mistake which HAS TO be
 * reported by TypeScript - if it stops being an error, the typecheck fails on that comment.
 */
import createQueryParams from "../queryparams/core/queryParams.ts";
import createLocationStore from "../queryparams/core/locationStore.ts";
import modURLSearchParams from "../queryparams/react/modURLSearchParams.ts";
import { createUseQueryParams } from "../queryparams/react/createUseQueryParams.ts";

import type { Navigate } from "../queryparams/core/queryParams.ts";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

function assertType<T extends true>(): T | void {}

declare const navigate: Navigate;

// one config, no annotations on encode / decode, used by every flavour
const config = {
  text: { default: "", getParam: "t", encode: (value: string) => value, decode: (value: string) => value },
};
void config;

type Expected = { text: string; page: number; tags: string[]; open: boolean };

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

// ─── React: modURLSearchParams ─────────────────────────────────────────────────────────────────

const plain = modURLSearchParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  tags: { default: [] as string[], encode: (value) => JSON.stringify(value), decode: (value) => JSON.parse(value) },
});

export function usePlain() {
  const { params, setParam, setParams } = plain.useQueryParams("", navigate);
  assertType<Equal<typeof params, { text: string; tags: string[] }>>();
  void params;
  setParam("text", "a");
  setParam("text", null);
  setParams({ tags: ["a"] });
  // @ts-expect-error wrong type of the value
  setParam("text", 1);
  // @ts-expect-error there is no key function, so no ctx
  plain.useQueryParams("", navigate, 1);
  plain.separateIndexedSearchParams("");
  // @ts-expect-error there is no key function, so no ctx
  plain.removeIndexedSearchParams("", 1);
}

const repeated = modURLSearchParams(
  { text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value } },
  (key, i: number) => `${key}-${i}`,
);

export function useRepeated() {
  repeated.useQueryParams("", navigate, 1);
  repeated.useQueryParams("", undefined, 1);
  // @ts-expect-error ctx is missing
  repeated.useQueryParams("", navigate);
  repeated.separateIndexedSearchParams("", 1);
  // @ts-expect-error ctx is missing
  repeated.separateIndexedSearchParams("");
  // @ts-expect-error ctx is missing
  repeated.removeIndexedSearchParams("");
}

// ─── React: createUseQueryParams - the same config shape, no annotations needed ────────────────

const useLocal = createUseQueryParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  open: { default: false, encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

export function useLocalState() {
  const { params, diff, setParam, setParams } = useLocal("", navigate);
  assertType<Equal<typeof params, { text: string; open: boolean }>>();
  assertType<Equal<typeof diff, { text?: string; open?: boolean }>>();
  void [params, diff];
  setParam("open", true);
  setParam("open", null);
  setParam("open");
  setParams({ text: null, open: false });
  // @ts-expect-error wrong type of the value
  setParam("open", "yes");
}
