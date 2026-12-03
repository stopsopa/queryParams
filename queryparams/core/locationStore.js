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
  const url = window.location.pathname + (query ? `?${query}` : "") + window.location.hash;
  if (history === "push") {
    window.history.pushState(window.history.state, "", url);
  } else {
    window.history.replaceState(window.history.state, "", url);
  }
  notify();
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
  navigation?.addEventListener("currententrychange", once);
  return () => {
    window.removeEventListener(EVENT, once);
    window.removeEventListener("popstate", once);
    navigation?.removeEventListener("currententrychange", once);
  };
}
function createLocationStore(queryParams, ...ctxArg) {
  const qp = queryParams;
  const ctx = ctxArg[0];
  const listeners = /* @__PURE__ */ new Set();
  const getSearchParams = () => qp.separate(currentSearch(), ctx);
  let snapshot = null;
  function getParams() {
    const key = getSearchParams().toString();
    if (!snapshot || snapshot.key !== key) {
      snapshot = { key, params: qp.decode(currentSearch(), ctx) };
    }
    return snapshot.params;
  }
  function write(next, current, history = "replace") {
    if (next.toString() !== current.toString()) {
      navigate(next, history);
    }
  }
  function setParams(updates) {
    const current = extractSearchParams(currentSearch());
    const next = qp.apply(current, updates, ctx);
    write(next, current, qp.historyMode(current, next, ctx));
  }
  let off = null;
  let lastKey = "";
  function subscribe(listener) {
    listeners.add(listener);
    if (!off) {
      lastKey = getSearchParams().toString();
      off = onLocationChange(() => {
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
    setParam: (name, value) => setParams({ [name]: value }),
    remove() {
      const current = extractSearchParams(currentSearch());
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
  createLocationStore as default,
  navigate,
  notify,
  onLocationChange
};
