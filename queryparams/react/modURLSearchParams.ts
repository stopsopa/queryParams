import { useCallback, useMemo } from "react";

import createQueryParams, { extractSearchParams } from "../core/queryParams.ts";

import type { KeyFn, ParamUpdates } from "../core/queryParams.ts";

/**
 * React flavour where THE URL IS THE STATE (no local copy of the values).
 * The router is injected (navigate), this file does not depend on any router library.
 *
 * const { useQueryParams, separateIndexedSearchParams } = modURLSearchParams(
 *   {
 *     text:     { default: "",    getParam: "t", encode: (v) => v, decode: (v) => v },
 *     checkbox: { default: false, getParam: "c", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
 *   },
 *   (key, i?: number) => `${key}-${i}`, // optional, for many instances of one component: t-1, c-1, t-2 ...
 * );
 *
 * // in component (react-router: const location = useLocation(); const navigate = useNavigate();)
 * const { params, setParam, setParams } = useQueryParams(location.search, navigate, i);
 * params.text;                                    // typed, default filled in
 * setParam("text", "abc");                        // ?t-1=abc
 * setParams({ text: "abc", checkbox: true });     // many keys in one navigation = one render
 */

// ─── Types ───────────────────────────────────────────────────────────────────

type ParamDef<T> = {
  default: T;
  getParam: string;
  encode: (value: T) => string;
  decode: (value: string) => T;
};

export type Navigate = (to: { search: string }, options?: { replace?: boolean }) => void;

// ─── Factory ─────────────────────────────────────────────────────────────────

export default function modURLSearchParams<C extends Record<string, unknown>, Ctx = unknown>(
  config: { [K in keyof C]: ParamDef<C[K]> },
  keyFn?: KeyFn<Ctx>,
) {
  const qp = createQueryParams<C, Ctx>(config, keyFn);

  /**
   * Extracts only the keys governed by this config (for given ctx) - sorted.
   * Use it in parent to pass to each child only its own slice of the url,
   * so React.memo() child rerenders only when its own params change.
   */
  function separateIndexedSearchParams(search: string | URLSearchParams, ctx?: Ctx): URLSearchParams {
    return qp.separate(search, ctx);
  }

  /**
   * Opposite of separateIndexedSearchParams: everything EXCEPT the keys governed by this config
   * (for given ctx). To remove one instance of a component from the url:
   *   navigate({ search: removeIndexedSearchParams(window.location.search, i).toString() }, { replace: true });
   */
  function removeIndexedSearchParams(search: string | URLSearchParams, ctx?: Ctx): URLSearchParams {
    return qp.remove(search, ctx);
  }

  function useQueryParams(search: string | URLSearchParams, navigate?: Navigate, ctx?: Ctx) {
    // Derive the current URLSearchParams from the search prop, filtered by allowed keys
    const currentParams = useMemo(() => qp.separate(search, ctx), [search, ctx]);

    // Compute the parsed params whenever the URLSearchParams change
    const params = useMemo(() => qp.decode(currentParams, ctx), [currentParams, ctx]);

    // ── setParams: update multiple keys at once ──────────────────────────────
    // If the new value equals the default, the key is removed from the URL
    // instead of being set — keeping the URL clean. The value will still
    // appear in `params` as the default.
    //
    // Reads live window.location.search (not the search argument) to keep this
    // callback stable between renders and to never work on stale url.
    const setParams = useCallback(
      (updates: ParamUpdates<C>) => {
        if (!navigate) return;
        const currentSearchParams = extractSearchParams(window.location.search);
        const next = qp.apply(currentSearchParams, updates, ctx);

        if (next.toString() !== currentSearchParams.toString()) {
          navigate({ search: next.toString() }, { replace: true });
        }
      },
      [navigate, ctx],
    );

    // ── setParam: update a single key ────────────────────────────────────────
    const setParam = useCallback(
      <K extends keyof C>(key: K, value: C[K] | null) => setParams({ [key]: value } as unknown as ParamUpdates<C>),
      [setParams],
    );

    return {
      params, // decoded + typed values, defaults filled in
      updatedURLSearchParams: currentParams, // only the keys governed by this hook (for given ctx)
      setParam,
      setParams,
    };
  }

  return {
    useQueryParams,
    separateIndexedSearchParams,
    removeIndexedSearchParams,
  };
}
