// GENERATED from locationStore.ts by scripts/transpile.ts - do not edit, edit the .ts file
import { extractSearchParams, stringifySearchParams } from "./queryParams.js";
const EVENT = "queryparams:change";
const hasWindow = () => typeof window !== "undefined";
const currentSearch = () => hasWindow() ? window.location.search : "";
function notify() {
  window.dispatchEvent(new Event(EVENT));
}
function navigate(search, history = "replace") {
  const query = (typeof search === "string" ? search : stringifySearchParams(search)).replace(/^\?/, "");
  return writeUrl(window.location.pathname + (query ? `?${query}` : "") + window.location.hash, history);
}
function onLocationChange(listener) {
  if (!hasWindow()) {
    return () => {
    };
  }
  let last = window.location.href;
  const once = () => {
    if (window.location.href === last) {
      return;
    }
    last = window.location.href;
    listener();
  };
  const navigation = window.navigation;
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
const refusedListeners = /* @__PURE__ */ new Set();
let refusedWarned = false;
function onWriteRefused(listener) {
  refusedListeners.add(listener);
  return () => refusedListeners.delete(listener);
}
function writeUrl(url, history) {
  try {
    if (history === "push") {
      window.history.pushState(window.history.state, "", url);
    } else {
      window.history.replaceState(window.history.state, "", url);
    }
  } catch (error) {
    refusedListeners.forEach((listener) => listener(error, url));
    if (!refusedWarned) {
      refusedWarned = true;
      console.warn(
        "queryparams: the browser refused to change the url (too many changes in a short time?) - this and following writes are lost until it accepts them again. See onWriteRefused() in core/locationStore.ts.",
        error
      );
    }
    return false;
  }
  notify();
  return true;
}
const browserLocation = {
  getSearch: currentSearch,
  setSearch: (search, history) => navigate(search, history),
  subscribe: onLocationChange
};
function createHashLocation() {
  const split = () => {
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
    subscribe: onLocationChange
  };
}
function createMemoryLocation(initial = "") {
  const withQuestionMark = (search) => {
    const query = search.replace(/^\?/, "");
    return query ? `?${query}` : "";
  };
  let current = withQuestionMark(initial);
  const listeners = /* @__PURE__ */ new Set();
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
    }
  };
}
function createLocationStore(queryParams, ...ctxArg) {
  const qp = queryParams;
  const ctx = ctxArg[0];
  const location = qp.location ?? browserLocation;
  const currentSearch2 = location.getSearch;
  const listeners = /* @__PURE__ */ new Set();
  const getSearchParams = () => qp.separate(currentSearch2(), ctx);
  let snapshot = null;
  function getParams() {
    const key = getSearchParams().toString();
    if (!snapshot || snapshot.key !== key) {
      snapshot = { key, params: qp.decode(currentSearch2(), ctx) };
    }
    return snapshot.params;
  }
  function write(next, current, history = "replace") {
    if (next.toString() !== current.toString()) {
      location.setSearch(stringifySearchParams(next), history);
    }
  }
  function setParams(updates) {
    const current = extractSearchParams(currentSearch2());
    const next = qp.apply(current, updates, ctx);
    write(next, current, qp.historyMode(current, next, ctx));
  }
  let off = null;
  let lastKey = "";
  function subscribe(listener) {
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
    getDiff: () => qp.diff(currentSearch2(), ctx),
    getSearchParams,
    setParams,
    setParam: (name, value) => setParams({ [name]: value }),
    remove() {
      const current = extractSearchParams(currentSearch2());
      write(qp.remove(current, ctx), current);
    },
    subscribe,
    destroy() {
      off?.();
      off = null;
      listeners.clear();
    }
  };
}
export {
  browserLocation,
  createHashLocation,
  createLocationStore,
  createMemoryLocation,
  navigate,
  notify,
  onLocationChange,
  onWriteRefused
};
