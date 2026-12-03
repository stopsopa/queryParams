import { extractSearchParams, stringifySearchParams } from "./queryParams.ts";

import type { CtxArg, ParamUpdates, QueryParams, ReadableURLSearchParams } from "./queryParams.ts";

/**
 * Browser binding for pages without a framework: the url of the page is the state.
 *
 * const qp = createQueryParams({ text: { default: "", encode: (v) => v, decode: (v) => v } });
 * const store = createLocationStore(qp);
 *
 * store.getParams().text;                       // read
 * store.setParam("text", "abc");                // write -> ?text=abc (history.replaceState)
 * store.setParams({ text: "abc" });             // many keys, one url change
 * const off = store.subscribe((params) => {});  // called when governed part of the url changes
 * store.destroy();                              // stop listening
 */

const EVENT = "queryparams:change";

/**
 * Replaces query string of the current url (path and hash stay) without reloading the page
 * and notifies all stores and onLocationChange() listeners.
 */
export function navigate(search: string | URLSearchParams): void {
  // string is taken as it is, any URLSearchParams (also a plain one) is written readable: : , / not percent encoded
  const query = (typeof search === "string" ? search : stringifySearchParams(search)).replace(/^\?/, "");
  const url = window.location.pathname + (query ? `?${query}` : "") + window.location.hash;
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Calls listener after every url change: navigate() from this module and browser back/forward.
 * Returns function which removes the listener.
 */
export function onLocationChange(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  window.addEventListener("popstate", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("popstate", listener);
  };
}

export type LocationStore<C> = {
  /** decoded + typed values from the current url, defaults filled in */
  getParams: () => C;
  /** only the params different than default */
  getDiff: () => Partial<C>;
  /** only the keys governed by this store, sorted */
  getSearchParams: () => ReadableURLSearchParams;
  setParam: <K extends keyof C>(name: K, value: C[K] | null) => void;
  setParams: (updates: ParamUpdates<C>) => void;
  /** listener is called only when the part of the url governed by this store changes */
  subscribe: (listener: (params: C) => void) => () => void;
  destroy: () => void;
};

/**
 * createLocationStore(qp)        config without key function
 * createLocationStore(qp, i)     config with key function: the index (ctx) is required
 */
export default function createLocationStore<C, Ctx = undefined>(
  queryParams: QueryParams<C, Ctx>,
  ...ctxArg: CtxArg<Ctx>
): LocationStore<C> {
  // inside ctx is always passed on; whether the caller has to give it is decided by the types (CtxArg)
  const qp = queryParams as unknown as QueryParams<C, unknown>;
  const ctx: unknown = ctxArg[0];

  const listeners = new Set<(params: C) => void>();

  const getSearchParams = () => qp.separate(window.location.search, ctx);
  const getParams = () => qp.decode(window.location.search, ctx);

  let last = getSearchParams().toString();

  const off = onLocationChange(() => {
    const current = getSearchParams().toString();
    if (current === last) {
      return;
    }
    last = current;
    const params = getParams();
    listeners.forEach((listener) => listener(params));
  });

  function setParams(updates: ParamUpdates<C>): void {
    const current = extractSearchParams(window.location.search);
    const next = qp.apply(current, updates, ctx);
    if (next.toString() !== current.toString()) {
      navigate(next);
    }
  }

  return {
    getParams,
    getDiff: () => qp.diff(window.location.search, ctx),
    getSearchParams,
    setParams,
    setParam: (name, value) => setParams({ [name]: value } as ParamUpdates<C>),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      off();
      listeners.clear();
    },
  };
}
