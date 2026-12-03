import { useState } from "react";

import createQueryParams, { extractSearchParams } from "../core/queryParams.ts";

import type { ParamConfig, ParamUpdates } from "../core/queryParams.ts";

/**
 * React flavour with local copy of the state. Two ways of use:
 *
 *   useQueryParams(location.search, navigate)   setParam() / setParams() WRITE THE URL through navigate
 *   useQueryParams(location.search)             the hook DOES NOT WRITE TO THE URL: setParam() / setParams()
 *                                               only return new URLSearchParams and the caller decides
 *                                               what to do with it (own router api, "Apply" button...)
 *
 * const useQueryParams = createUseQueryParams({
 *   text:     { default: "",    getParam: "t", encode: (v: string) => v, decode: (v: string) => v },
 *   checkbox: { default: false, getParam: "c", encode: (v: boolean) => (v ? "1" : "0"), decode: (v: string) => v === "1" },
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

// ---- Type Utilities ----

export type Navigate = (to: { search: string }, options?: { replace?: boolean }) => void;

// decode returns `unknown` instead of `T` on purpose: when decode returns `any`
// (e.g. JSON.parse) it would poison the inference of T. This way T is inferred
// from `default` (and encode) only.
type ParamValueInput<T> = {
  default: T;
  /** key used in the url; when omitted the name of the param in the config is used. Keep it short. */
  getParam?: string;
  encode: (value: T) => string;
  decode: (value: string) => unknown;
};

type ParamConfigInput = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: ParamValueInput<any>;
};

type InferParamTypes<C extends ParamConfigInput> = {
  [K in keyof C]: C[K] extends ParamValueInput<infer T> ? T : never;
};

type SetParam<C extends ParamConfigInput> = <K extends keyof C>(
  key: K,
  value?: InferParamTypes<C>[K] | null,
) => URLSearchParams;

type SetParams<C extends ParamConfigInput> = (
  updates: Partial<{ [K in keyof C]: InferParamTypes<C>[K] | null | undefined }>,
) => URLSearchParams;

type UseQueryParamsReturn<C extends ParamConfigInput> = {
  /** all current values (decoded from URL or defaulted) */
  params: InferParamTypes<C>;
  /** only keys that differ from their default */
  diff: Partial<InferParamTypes<C>>;
  /** returns new URLSearchParams with a single key updated and triggers rerender */
  setParam: SetParam<C>;
  /** returns new URLSearchParams with multiple keys updated and triggers rerender */
  setParams: SetParams<C>;
  /** internal state: all keys of the url passed to the hook (also the foreign ones) with updates applied */
  updatedURLSearchParams: URLSearchParams;
};

// ---- createUseQueryParams ----

export function createUseQueryParams<C extends ParamConfigInput>(config: C) {
  type Values = InferParamTypes<C>;

  const qp = createQueryParams<Values>(config as unknown as ParamConfig<Values>);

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

    const setParams: SetParams<C> = (updates) => {
      const normalized: Record<string, unknown> = {};
      for (const key in updates) {
        normalized[key] = updates[key] ?? null; // null and undefined -> reset to default
      }
      const next = qp.apply(updatedURLSearchParams, normalized as ParamUpdates<Values>);
      setState({ inputKey, searchParams: next });
      if (navigate && next.toString() !== updatedURLSearchParams.toString()) {
        navigate({ search: next.toString() }, { replace: true });
      }
      return next;
    };

    const setParam: SetParam<C> = (key, value) => setParams({ [key]: value } as Parameters<SetParams<C>>[0]);

    return {
      params: qp.decode(updatedURLSearchParams),
      diff: qp.diff(updatedURLSearchParams),
      setParam,
      setParams,
      updatedURLSearchParams,
    };
  };
}
