import { useMemo, useSyncExternalStore } from "react";

import createQueryParams from "../core/queryParams.ts";
import createLocationStore, { onLocationChange } from "../core/locationStore.ts";

import type {
  KeyFn,
  ParamConfig,
  ParamUpdates,
  QueryParams,
  QueryParamsOptions,
  ReadableURLSearchParams,
  ReadonlyValues,
} from "../core/queryParams.ts";

/**
 * React flavour: THE URL IS THE STATE. There is no copy of the values in React state: the hook
 * subscribes the component to the url (useSyncExternalStore over core/locationStore.ts).
 *
 * No router needed, nothing to pass in: no location, no navigate.
 * The component rerenders only when ITS OWN keys change in the url, so no React.memo / useCallback
 * is needed to keep other components from rerendering.
 *
 * // outside of the component - the factory creates the hook once
 * const { useQueryParams } = createUseQueryParams({
 *   text:     { default: "",    getParam: "t", encode: (v) => v, decode: (v) => v },
 *   checkbox: { default: false, getParam: "c", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
 * });
 *
 * // in component
 * const { params, setParam, setParams } = useQueryParams();
 * params.text;                                    // typed, default filled in
 * setParam("text", "abc");                        // ?t=abc
 * setParams({ text: "abc", checkbox: true });     // many keys, one url change, one render
 * setParam("text", null);                         // back to default, key removed from the url
 *
 * Many instances of one component - key function as the second argument, then the index is required:
 *
 * const { useQueryParams } = createUseQueryParams(config, (key, i: number) => `${key}-${i}`);
 * const { params, setParam, remove } = useQueryParams(i);     // ?t-1=abc&c-1=1
 * remove();                                                   // removes all keys of instance i from the url
 *
 * Works together with a router: the router can change the url too (see onLocationChange() in
 * core/locationStore.ts for how that is noticed).
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export type UseQueryParamsReturn<C> = {
  /**
   * Decoded + typed values, defaults filled in. The same object until the keys of this hook change in the url.
   * Read only: to change a value give a new one to setParam(), e.g. setParam("tags", [...params.tags, "x"])
   */
  params: ReadonlyValues<C>;
  /** only the params whose value differs from its default */
  diff: Partial<ReadonlyValues<C>>;
  /** only the keys governed by this hook (for given ctx), in the order of the config */
  searchParams: ReadableURLSearchParams;
  /** null = back to default. Stable function (the same on every render) */
  setParam: <K extends keyof C>(key: K, value: ParamUpdates<C>[K]) => void;
  /** many keys, one url change. Stable function */
  setParams: (updates: ParamUpdates<C>) => void;
  /** removes all keys of this hook (for given ctx) from the url. Stable function */
  remove: () => void;
};

type UseQueryParams<C, Ctx> = [Ctx] extends [undefined]
  ? () => UseQueryParamsReturn<C>
  : (ctx: Ctx) => UseQueryParamsReturn<C>;

// ─── useLocationSearch ───────────────────────────────────────────────────────

const getSearch = () => window.location.search;
const getServerSearch = () => "";

/**
 * Current query string of the page ("?a=b" or ""). Rerenders the component on EVERY change of the url.
 * For the rare component which needs the whole url (e.g. a list of instances derived from the keys
 * present in the url). For values use useQueryParams() - it rerenders only for its own keys.
 */
export function useLocationSearch(): string {
  return useSyncExternalStore(onLocationChange, getSearch, getServerSearch);
}

// ─── Factory ─────────────────────────────────────────────────────────────────

/**
 * createUseQueryParams(config)           useQueryParams()
 * createUseQueryParams(config, keyFn)    useQueryParams(ctx) - ctx is required, its type is the type
 *                                        of the second argument of keyFn (keep it a string or a number)
 *
 * Optional third argument: { onError } - see QueryParamsOptions in core/queryParams.ts.
 *
 * Returns also "qp": pure functions of core/queryParams.ts for the same config (qp.apply() to build links ...).
 */
export function createUseQueryParams<C extends Record<string, unknown>, Ctx = undefined>(
  config: ParamConfig<C>,
  keyFn?: KeyFn<Ctx>,
  options?: QueryParamsOptions,
) {
  const qp = createQueryParams<C, Ctx>(config, keyFn, options);

  // inside ctx is always passed on; whether the caller has to give it is decided by the types
  const loose = qp as unknown as QueryParams<C, unknown>;

  // on the server there is no url: everything at default
  const serverParams = loose.decode("", undefined);
  const getServerParams = () => serverParams;

  function useQueryParams(ctx?: unknown): UseQueryParamsReturn<C> {
    // cheap, no side effects: the store starts listening to the url when React subscribes to it
    const store = useMemo(() => createLocationStore(loose, ctx), [ctx]);

    const params = useSyncExternalStore(store.subscribe, store.getParams, getServerParams);

    return useMemo(
      () => ({
        params,
        diff: store.getDiff(),
        searchParams: store.getSearchParams(),
        setParam: store.setParam,
        setParams: store.setParams,
        remove: store.remove,
      }),
      [store, params],
    );
  }

  return {
    useQueryParams: useQueryParams as UseQueryParams<C, Ctx>,
    qp,
  };
}
