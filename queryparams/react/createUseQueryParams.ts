import { useState } from "react";

import createQueryParams, { extractSearchParams } from "../core/queryParams.ts";

import type { Navigate, ParamConfig, ParamUpdates, ReadableURLSearchParams } from "../core/queryParams.ts";

/**
 * React flavour with local copy of the state. Two ways of use:
 *
 *   useQueryParams(location.search, navigate)   setParam() / setParams() WRITE THE URL through navigate
 *   useQueryParams(location.search)             the hook DOES NOT WRITE TO THE URL: setParam() / setParams()
 *                                               only return new URLSearchParams and the caller decides
 *                                               what to do with it (own router api, "Apply" button...)
 *
 * const useQueryParams = createUseQueryParams({
 *   text:     { default: "",    getParam: "t", encode: (v) => v, decode: (v) => v },
 *   checkbox: { default: false, getParam: "c", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
 * });
 *
 * // in component (react-router: const location = useLocation(); const navigate = useNavigate();)
 * const { params, diff, setParam, setParams } = useQueryParams(location.search, navigate);
 * params.text;                                              // typed, default filled in
 * diff;                                                     // only values different than default
 * setParam("text", "abc");                                  // ?t=abc
 * setParams({ text: "abc", checkbox: true });               // many keys, one navigation
 * setParam("text", null);                                   // null / undefined -> back to default
 *
 * // without navigate - writing the url is up to you (returned URLSearchParams has readable toString()):
 * const next = setParam("text", "abc");
 * myRouter.replace(`?${next}`);
 */

// ---- Types ----

export type { Navigate };

type UseQueryParamsReturn<C> = {
  /** all current values (decoded from URL or defaulted) */
  params: C;
  /** only keys that differ from their default */
  diff: Partial<C>;
  /** returns new URLSearchParams with a single key updated and triggers rerender. null / undefined = back to default */
  setParam: <K extends keyof C>(key: K, value?: C[K] | null) => ReadableURLSearchParams;
  /** returns new URLSearchParams with multiple keys updated and triggers rerender */
  setParams: (updates: { [K in keyof C]?: C[K] | null }) => ReadableURLSearchParams;
  /** internal state: all keys of the url passed to the hook (also the foreign ones) with updates applied */
  updatedURLSearchParams: ReadableURLSearchParams;
};

// ---- createUseQueryParams ----

export function createUseQueryParams<C extends Record<string, unknown>>(config: ParamConfig<C>) {
  const qp = createQueryParams<C>(config);

  /**
   * urlInput: full url, path, "?a=b", "a=b" or URLSearchParams.
   * navigate: optional. When given, setParam() / setParams() also write the url through it.
   * The hook is decoupled from any router - the caller decides what to pass.
   */
  return function useQueryParams(urlInput: string | URLSearchParams, navigate?: Navigate): UseQueryParamsReturn<C> {
    const inputKey = urlInput.toString();

    const [state, setState] = useState(() => ({ inputKey, searchParams: extractSearchParams(urlInput) }));

    let updatedURLSearchParams = state.searchParams;

    // new url from outside wins over the local state
    if (state.inputKey !== inputKey) {
      updatedURLSearchParams = extractSearchParams(urlInput);
      setState({ inputKey, searchParams: updatedURLSearchParams });
    }

    const setParams: UseQueryParamsReturn<C>["setParams"] = (updates) => {
      const normalized: ParamUpdates<C> = {};
      for (const key in updates) {
        normalized[key] = updates[key] ?? null; // null and undefined -> reset to default
      }
      const next = qp.apply(updatedURLSearchParams, normalized);
      setState({ inputKey, searchParams: next });
      if (navigate && next.toString() !== updatedURLSearchParams.toString()) {
        navigate({ search: next.toString() }, { replace: true });
      }
      return next;
    };

    const setParam: UseQueryParamsReturn<C>["setParam"] = (key, value) =>
      setParams({ [key]: value } as { [K in keyof C]?: C[K] | null });

    return {
      params: qp.decode(updatedURLSearchParams),
      diff: qp.diff(updatedURLSearchParams),
      setParam,
      setParams,
      updatedURLSearchParams,
    };
  };
}
