import { extractSearchParams, stringifySearchParams } from "./queryParams.ts";

import type {
  CtxArg,
  ParamUpdates,
  QueryLocation,
  QueryParams,
  ReadableURLSearchParams,
  ReadonlyValues,
} from "./queryParams.ts";

/**
 * Browser binding: the url of the page is the state. Used directly by pages without a framework,
 * and by the React hook (react/useQueryParams.ts) which is a thin layer over it.
 *
 * const qp = createQueryParams({ text: { default: "", key: "t", encode: (v) => v, decode: (v) => v } });
 * const store = createLocationStore(qp);
 *
 * store.getParams().text;                       // read
 * store.setParam("text", "abc");                // write -> ?t=abc (history.replaceState)
 * store.setParams({ text: "abc" });             // many keys, one url change
 *                                               // (a new history entry only for params with history: "push")
 * const off = store.subscribe((params) => {});  // called when governed part of the url changes
 * store.remove();                               // removes all keys of this store from the url
 *
 * Nothing is copied: every read decodes the current url, every write starts from the current url.
 */

const EVENT = "queryparams:change";

const hasWindow = () => typeof window !== "undefined";

const currentSearch = () => (hasWindow() ? window.location.search : "");

/**
 * Tells all stores and onLocationChange() listeners that the url might have changed.
 * Needed only after changing the url with something which is not this library (history.pushState of
 * a router) in a browser without the Navigation API - see onLocationChange().
 */
export function notify(): void {
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Writes query string of the current url (path and hash stay) without reloading the page
 * and notifies all stores and onLocationChange() listeners.
 *
 * history: "replace" (default) replaces the current entry of the history of the browser,
 *          "push" adds a new one, so the back button returns to the url from before the call.
 *
 * Never throws. Returns false when the browser refused the change (see onWriteRefused() below).
 */
export function navigate(search: string | URLSearchParams, history: "replace" | "push" = "replace"): boolean {
  // string is taken as it is, any URLSearchParams (also a plain one) is written readable: : , / not percent encoded
  const query = (typeof search === "string" ? search : stringifySearchParams(search)).replace(/^\?/, "");
  return writeUrl(window.location.pathname + (query ? `?${query}` : "") + window.location.hash, history);
}

/**
 * Calls listener after every change of the url, once per change:
 *   - navigate() / notify() from this module
 *   - browser back / forward (popstate)
 *   - any other change (history.pushState / replaceState called by a router or other code) in
 *     browsers with the Navigation API. Elsewhere such code has to call notify() after its change.
 * Returns function which removes the listener.
 */
export function onLocationChange(listener: () => void): () => void {
  if (!hasWindow()) {
    return () => {};
  }

  let last = window.location.href;

  // one change of the url can arrive through more than one of the events below
  const once = () => {
    if (window.location.href === last) {
      return;
    }
    last = window.location.href;
    listener();
  };

  const navigation = (window as { navigation?: EventTarget }).navigation;

  window.addEventListener(EVENT, once);
  window.addEventListener("popstate", once);
  window.addEventListener("hashchange", once);
  navigation?.addEventListener("currententrychange", once);

  return () => {
    window.removeEventListener(EVENT, once);
    window.removeEventListener("popstate", once);
    window.removeEventListener("hashchange", once);
    navigation?.removeEventListener("currententrychange", once);
  };
}

// ─── Where the query string lives (QueryLocation) ────────────────────────────

// ─── A write refused by the browser ──────────────────────────────────────────

const refusedListeners = new Set<(error: unknown, url: string) => void>();

let refusedWarned = false;

/**
 * Browsers limit how often the url may be changed. Safari (and every browser on iPhone / iPad)
 * allows 100 calls of history.replaceState() / pushState() in 10 seconds and throws a SecurityError
 * for every call above that, until the 10 seconds have passed.
 *
 * The library catches that error: a refused write does not break the page. But it IS refused: the url
 * keeps its previous value, and so does everything which reads the state from it.
 * It is reached by changes which come faster than 10 per second for a while: a key held down,
 * a slider / drag / scroll bound to a param, setParam() in a loop. Not by normal typing.
 *
 * Listener is called for every refused write (to count them, to show a message, to report).
 * Returns function which removes the listener.
 */
export function onWriteRefused(listener: (error: unknown, url: string) => void): () => void {
  refusedListeners.add(listener);
  return () => refusedListeners.delete(listener);
}

/** true: written. false: the browser refused (see onWriteRefused) - nothing changed, nobody is notified */
function writeUrl(url: string, history: "replace" | "push"): boolean {
  try {
    if (history === "push") {
      window.history.pushState(window.history.state, "", url);
    } else {
      window.history.replaceState(window.history.state, "", url);
    }
  } catch (error) {
    refusedListeners.forEach((listener) => listener(error, url));
    if (!refusedWarned) {
      refusedWarned = true; // once per page, not once per keystroke
      console.warn(
        "queryparams: the browser refused to change the url (too many changes in a short time?) - " +
          "this and following writes are lost until it accepts them again. See onWriteRefused() in core/locationStore.ts.",
        error,
      );
    }
    return false;
  }
  notify();
  return true;
}

/**
 * The default: query string of the address bar, https://example.com/path?a=b
 */
export const browserLocation: QueryLocation = {
  getSearch: currentSearch,
  setSearch: (search, history) => navigate(search, history),
  subscribe: onLocationChange,
};

/**
 * For applications with a hash router, which keeps its path AND its query string inside the hash:
 *   https://example.com/app#/users/5?t=abc&o=1
 * The library reads and writes the part of the hash after "?" and leaves the rest of the url alone.
 *
 *   const { useQueryParams } = createUseQueryParams(config, undefined, { location: createHashLocation() });
 */
export function createHashLocation(): QueryLocation {
  // "#/users/5?t=abc" -> ["#/users/5", "?t=abc"]
  const split = (): [string, string] => {
    const hash = hasWindow() ? window.location.hash : "";
    const at = hash.indexOf("?");
    return at === -1 ? [hash, ""] : [hash.slice(0, at), hash.slice(at)];
  };

  return {
    getSearch: () => split()[1],
    setSearch(search, history) {
      const query = search.replace(/^\?/, "");
      const path = split()[0] || "#";
      writeUrl(window.location.pathname + window.location.search + path + (query ? `?${query}` : ""), history);
    },
    subscribe: onLocationChange,
  };
}

/**
 * Query string kept in a variable, no browser involved:
 *   - unit tests of code which uses the library
 *   - server rendering: createMemoryLocation(new URL(request.url).search) gives the values of that request
 *   - a query string which is not the page's own (editing a link, a preview)
 *
 *   const location = createMemoryLocation("?t=abc");
 *   const store = createLocationStore(createQueryParams(config, undefined, { location }));
 *   store.setParam("text", "def");
 *   location.getSearch();    // "?t=def"
 */
export function createMemoryLocation(initial = ""): QueryLocation {
  const withQuestionMark = (search: string) => {
    const query = search.replace(/^\?/, "");
    return query ? `?${query}` : "";
  };

  let current = withQuestionMark(initial);

  const listeners = new Set<() => void>();

  return {
    getSearch: () => current,
    setSearch(search) {
      const next = withQuestionMark(search);
      if (next === current) {
        return;
      }
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type LocationStore<C> = {
  /**
   * Decoded + typed values from the current url, defaults filled in.
   * Returns THE SAME object as long as the governed part of the url is the same. Read only.
   */
  getParams: () => ReadonlyValues<C>;
  /** only the params different than default */
  getDiff: () => Partial<ReadonlyValues<C>>;
  /** only the keys governed by this store, in the order of the config */
  getSearchParams: () => ReadableURLSearchParams;
  /** null = back to default */
  setParam: <K extends keyof C>(name: K, value: ParamUpdates<C>[K]) => void;
  setParams: (updates: ParamUpdates<C>) => void;
  /** removes all keys governed by this store from the url (e.g. when an instance of a component is deleted) */
  remove: () => void;
  /** listener is called only when the part of the url governed by this store changes */
  subscribe: (listener: (params: ReadonlyValues<C>) => void) => () => void;
  /** removes all listeners */
  destroy: () => void;
};

/**
 * createLocationStore(qp)        config without key function
 * createLocationStore(qp, i)     config with key function: the index (ctx) is required
 *
 * Creating a store is cheap and has no side effects: it starts listening to the url with the
 * first subscribe() and stops when the last listener is removed.
 *
 * The store works on the address bar of the browser. For a hash router, tests or the server give
 * another place in the options of the config: createQueryParams(config, keyFn, { location }) -
 * see browserLocation / createHashLocation() / createMemoryLocation() above.
 */
export function createLocationStore<C, Ctx = undefined>(
  queryParams: QueryParams<C, Ctx>,
  ...ctxArg: CtxArg<Ctx>
): LocationStore<C> {
  // inside ctx is always passed on; whether the caller has to give it is decided by the types (CtxArg)
  const qp = queryParams as unknown as QueryParams<C, unknown>;
  const ctx: unknown = ctxArg[0];

  // where the query string lives: the address bar of the browser unless the config says otherwise
  const location = qp.location ?? browserLocation;
  const currentSearch = location.getSearch;

  const listeners = new Set<(params: ReadonlyValues<C>) => void>();

  const getSearchParams = () => qp.separate(currentSearch(), ctx);

  // the same params object is returned until the governed part of the url changes
  let snapshot: { key: string; params: ReadonlyValues<C> } | null = null;

  function getParams(): ReadonlyValues<C> {
    const key = getSearchParams().toString();
    if (!snapshot || snapshot.key !== key) {
      snapshot = { key, params: qp.decode(currentSearch(), ctx) };
    }
    return snapshot.params;
  }

  function write(next: URLSearchParams, current: URLSearchParams, history: "replace" | "push" = "replace"): void {
    if (next.toString() !== current.toString()) {
      location.setSearch(stringifySearchParams(next), history);
    }
  }

  function setParams(updates: ParamUpdates<C>): void {
    const current = extractSearchParams(currentSearch());
    const next = qp.apply(current, updates, ctx);
    // a param defined with history: "push" changed -> new entry in the history of the browser
    write(next, current, qp.historyMode(current, next, ctx));
  }

  let off: (() => void) | null = null;
  let lastKey = "";

  function subscribe(listener: (params: ReadonlyValues<C>) => void): () => void {
    listeners.add(listener);

    if (!off) {
      lastKey = getSearchParams().toString();
      off = location.subscribe(() => {
        const key = getSearchParams().toString();
        if (key === lastKey) {
          return;
        }
        lastKey = key;
        const params = getParams();
        listeners.forEach((each) => each(params));
      });
    }

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && off) {
        off();
        off = null;
      }
    };
  }

  return {
    getParams,
    getDiff: () => qp.diff(currentSearch(), ctx),
    getSearchParams,
    setParams,
    setParam: (name, value) => setParams({ [name]: value } as ParamUpdates<C>),
    remove() {
      const current = extractSearchParams(currentSearch());
      write(qp.remove(current, ctx), current);
    },
    subscribe,
    destroy() {
      off?.();
      off = null;
      listeners.clear();
    },
  };
}
