import assert from "node:assert";
import { afterEach, beforeEach, describe, it, mock } from "node:test";

import { createQueryParams } from "../queryparams/core/queryParams.ts";
import {
  createLocationStore,
  createHashLocation,
  createMemoryLocation,
  isWaitingToWrite,
  navigate,
  notify,
  onLocationChange,
  onWriteRefused,
} from "../queryparams/core/locationStore.ts";

/**
 * pnpm test
 *
 * Minimal fake of the browser: location, history.replaceState / pushState and events.
 */
function fakeWindow(search = "", hash = "#h") {
  const target = new EventTarget();
  const location = { pathname: "/page", search, hash, href: "" };
  const update = (url: string) => {
    const parsed = new URL(url, "http://localhost");
    location.pathname = parsed.pathname;
    location.search = parsed.search;
    location.hash = parsed.hash;
    location.href = parsed.href;
  };
  update(`/page${search}${hash}`);

  // urls of the entries of the history, the last one is the current one
  const entries = [location.href];

  // like Safari: after "limit" calls every next one throws, until limit is raised again
  const budget = { limit: Infinity, calls: 0 };
  const spend = () => {
    budget.calls += 1;
    if (budget.calls > budget.limit) {
      throw new Error("SecurityError: Attempt to use history.replaceState() more than 100 times per 10 seconds");
    }
  };

  const window = {
    location,
    entries,
    budget,
    history: {
      state: null,
      replaceState: (_state: unknown, _title: string, url: string) => {
        spend();
        update(url);
        entries[entries.length - 1] = location.href;
      },
      pushState: (_state: unknown, _title: string, url: string) => {
        spend();
        update(url);
        entries.push(location.href);
      },
    },
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };

  (globalThis as { window?: unknown }).window = window;

  return window;
}

const def = { default: "", encode: (v: string) => v, decode: (v: string) => v };

const config = {
  text: { ...def, key: "t" },
  tags: {
    default: [] as string[],
    key: "g",
    encode: (v: string[]) => v.join(","),
    decode: (v: string) => v.split(","),
  },
  open: { default: false, key: "o", encode: (v: boolean) => (v ? "1" : "0"), decode: (v: string) => v === "1" },
};

describe("locationStore", () => {
  let window: ReturnType<typeof fakeWindow>;

  beforeEach(() => {
    window = fakeWindow("?x=1&t=abc");
  });

  it("reads the current url", () => {
    const store = createLocationStore(createQueryParams(config));
    assert.deepStrictEqual(store.getParams(), { text: "abc", tags: [], open: false });
    assert.deepStrictEqual(store.getDiff(), { text: "abc" });
    assert.strictEqual(store.getSearchParams().toString(), "t=abc");
  });

  it("writes only own keys, keeps path, hash and foreign keys, readable", () => {
    const store = createLocationStore(createQueryParams(config));
    store.setParam("text", "a:b,c/d");
    assert.strictEqual(window.location.href, "http://localhost/page?x=1&t=a:b,c/d#h");
    store.setParams({ open: true, text: null });
    assert.strictEqual(window.location.search, "?x=1&o=1");
  });

  it("two setParam calls in a row accumulate (every write starts from the current url)", () => {
    const store = createLocationStore(createQueryParams(config));
    store.setParam("text", "one");
    store.setParam("open", true);
    assert.strictEqual(window.location.search, "?x=1&t=one&o=1");
  });

  it("write does not erase a change made by somebody else", () => {
    const store = createLocationStore(createQueryParams(config));
    window.history.pushState(null, "", "/page?tab=2");
    store.setParam("text", "abc");
    assert.strictEqual(window.location.search, "?tab=2&t=abc");
  });

  it("getParams returns the same object until own keys change, values keep identity", () => {
    const store = createLocationStore(createQueryParams(config));
    navigate("?t=abc&g=a,b");
    const first = store.getParams();
    assert.strictEqual(store.getParams(), first);

    navigate("?t=abc&g=a,b&foreign=1");
    assert.strictEqual(store.getParams(), first, "foreign key changed: the same object");

    store.setParam("text", "changed");
    const second = store.getParams();
    assert.notStrictEqual(second, first);
    assert.strictEqual(second.tags, first.tags, "tags did not change in the url: the same array");
  });

  it("subscribe: called only for own keys, unsubscribe stops it", () => {
    const store = createLocationStore(createQueryParams(config));
    const calls: unknown[] = [];
    const off = store.subscribe((params) => calls.push(params.text));

    navigate("?x=2&t=abc");
    assert.deepStrictEqual(calls, [], "foreign key only");

    navigate("?x=2&t=def");
    assert.deepStrictEqual(calls, ["def"]);

    off();
    navigate("?x=2&t=ghi");
    assert.deepStrictEqual(calls, ["def"]);
    assert.strictEqual(store.getParams().text, "ghi", "reading works without subscription");
  });

  it("url changed by somebody else: seen after notify()", () => {
    const store = createLocationStore(createQueryParams(config));
    const calls: string[] = [];
    store.subscribe((params) => calls.push(params.text));

    window.history.pushState(null, "", "/page?t=router");
    assert.deepStrictEqual(calls, []);
    notify();
    assert.deepStrictEqual(calls, ["router"]);
  });

  it("stores of indexed instances don't disturb each other, remove() deletes only own keys", () => {
    const qp = createQueryParams(config, (key, i: number) => `${key}-${i}`);
    const one = createLocationStore(qp, 1);
    const two = createLocationStore(qp, 2);
    const calls: string[] = [];
    one.subscribe(() => calls.push("one"));
    two.subscribe(() => calls.push("two"));

    two.setParams({ text: "b", open: true });
    assert.deepStrictEqual(calls, ["two"]);
    one.setParam("text", "a");
    assert.deepStrictEqual(calls, ["two", "one"]);
    assert.strictEqual(window.location.search, "?x=1&t=abc&t-2=b&o-2=1&t-1=a");

    two.remove();
    assert.strictEqual(window.location.search, "?x=1&t=abc&t-1=a");
    assert.deepStrictEqual(calls, ["two", "one", "two"]);
  });

  it('history: "replace" by default, "push" only when a param defined with it changes', () => {
    const qp = createQueryParams({
      text: { ...def, key: "t" },
      page: { default: 1, key: "p", history: "push", encode: String, decode: Number },
    });
    const store = createLocationStore(qp);
    const search = () => window.entries.map((url) => new URL(url).search);

    store.setParam("text", "a");
    store.setParam("text", "ab");
    assert.deepStrictEqual(search(), ["?x=1&t=ab"], "typing replaces the entry");

    store.setParam("page", 2);
    assert.deepStrictEqual(search(), ["?x=1&t=ab", "?x=1&t=ab&p=2"], "page adds an entry");

    store.setParam("page", 2);
    assert.strictEqual(window.entries.length, 2, "the same value: nothing is written");

    store.setParam("text", "abc");
    assert.strictEqual(window.entries.length, 2, "text again: replace");

    store.setParams({ text: "abcd", page: 3 });
    assert.strictEqual(window.entries.length, 3, "several params, one of them with push: one new entry");
    assert.strictEqual(window.location.search, "?x=1&t=abcd&p=3");

    store.setParam("page", null);
    assert.strictEqual(window.entries.length, 4, "back to default is a change too");

    store.remove();
    assert.strictEqual(window.entries.length, 4, "remove() replaces");
  });

  it("a write refused by the browser (Safari: more than 100 in 10 seconds) does not throw", () => {
    const warn = console.warn;
    const warnings: unknown[] = [];
    console.warn = (...args: unknown[]) => warnings.push(args[0]);

    try {
      const store = createLocationStore(createQueryParams(config));
      const refused: string[] = [];
      const off = onWriteRefused((error, url) => refused.push(`${(error as Error).message.slice(0, 13)}|${url}`));
      const calls: string[] = [];
      store.subscribe((params) => calls.push(params.text));

      window.budget.limit = 2;

      store.setParam("text", "1");
      store.setParam("text", "12");
      assert.strictEqual(window.location.search, "?x=1&t=12");

      // from now on the browser refuses
      assert.doesNotThrow(() => store.setParam("text", "123"));
      assert.doesNotThrow(() => store.setParam("text", "1234"));
      assert.strictEqual(navigate("?t=direct"), false, "navigate() tells it by its result");

      assert.strictEqual(window.location.search, "?x=1&t=12", "the url keeps the last accepted value");
      assert.strictEqual(store.getParams().text, "12", "and so does the state");
      assert.deepStrictEqual(calls, ["1", "12"], "nobody is notified about a write which did not happen");
      assert.deepStrictEqual(refused, [
        "SecurityError|/page?x=1&t=123#h",
        "SecurityError|/page?x=1&t=1234#h",
        "SecurityError|/page?t=direct#h",
      ]);
      assert.strictEqual(warnings.length, 1, "one warning in the console per page, not one per write");

      // the browser accepts again
      window.budget.limit = Infinity;
      store.setParam("text", "works again");
      assert.strictEqual(store.getParams().text, "works again");

      off();
    } finally {
      console.warn = warn;
    }
  });

  it("onLocationChange: once per change, also for popstate", () => {
    let count = 0;
    const off = onLocationChange(() => (count += 1));
    navigate("?a=1");
    notify(); // url did not change since the last call
    assert.strictEqual(count, 1);

    window.history.pushState(null, "", "/page?a=2");
    window.dispatchEvent(new Event("popstate"));
    assert.strictEqual(count, 2);

    off();
    navigate("?a=3");
    assert.strictEqual(count, 2);
  });
});

describe("fastChanging: a refused change is kept and written later", () => {
  let window: ReturnType<typeof fakeWindow>;

  const fast = {
    text: { ...def, key: "t", fastChanging: true },
    other: { ...def, key: "o" },
  };

  let clock = Date.now();

  const quiet = (run: () => void) => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      run();
    } finally {
      console.warn = warn;
    }
  };

  beforeEach(() => {
    // mocked clock, started later than any "the browser refused a moment ago" time left by a previous test
    clock += 60000;
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: clock });
    window = fakeWindow("?x=1");
  });

  afterEach(() => {
    clock = Date.now(); // mocked time moved by the ticks of the test
    mock.timers.reset();
  });

  it("nothing is different while the browser accepts", () => {
    const store = createLocationStore(createQueryParams(fast));
    store.setParam("text", "a");
    store.setParam("text", "ab");
    assert.strictEqual(window.location.search, "?x=1&t=ab");
    assert.strictEqual(isWaitingToWrite(), false);
  });

  it("refused: the state has every change at once, the address bar gets the last one later", () =>
    quiet(() => {
      const store = createLocationStore(createQueryParams(fast));
      const seen: string[] = [];
      store.subscribe((params) => seen.push(params.text));

      window.budget.limit = 2;
      store.setParam("text", "1");
      store.setParam("text", "12");
      store.setParam("text", "123"); // refused by the browser
      store.setParam("text", "1234"); // not even tried: the browser refused a moment ago
      store.setParam("text", "12345");

      assert.strictEqual(store.getParams().text, "12345", "nothing is lost");
      assert.deepStrictEqual(seen, ["1", "12", "123", "1234", "12345"], "everybody was told about every change");
      assert.strictEqual(window.location.search, "?x=1&t=12", "the address bar is behind");
      assert.strictEqual(isWaitingToWrite(), true);
      const callsWhileRefusing = window.budget.calls;

      // still refusing: the retry fails, the value keeps waiting
      mock.timers.tick(1000);
      assert.strictEqual(window.location.search, "?x=1&t=12");
      assert.strictEqual(store.getParams().text, "12345");

      // the browser accepts again: the next retry writes the last value, once
      window.budget.limit = Infinity;
      mock.timers.tick(1000);
      assert.strictEqual(window.location.search, "?x=1&t=12345");
      assert.strictEqual(isWaitingToWrite(), false);
      assert.strictEqual(store.getParams().text, "12345");
      assert.strictEqual(
        window.budget.calls,
        callsWhileRefusing + 2,
        "one failed and one successful retry, not one per change",
      );
      assert.strictEqual(seen.length, 5, "writing it later is not a change of the state");
    }));

  it("a param without fastChanging is still lost when refused - unless something already waits", () =>
    quiet(() => {
      const store = createLocationStore(createQueryParams(fast));
      window.budget.limit = 0;

      store.setParam("other", "lost");
      assert.strictEqual(store.getParams().other, "", "lost, as before");
      assert.strictEqual(isWaitingToWrite(), false);

      store.setParam("text", "kept");
      // this change is computed from the waiting url and contains it, so it waits too
      store.setParam("other", "together");
      assert.deepStrictEqual(store.getParams(), { text: "kept", other: "together" });

      window.budget.limit = Infinity;
      mock.timers.tick(1000);
      assert.strictEqual(window.location.search, "?x=1&t=kept&o=together");
    }));

  it("dropped, not written, when the address bar was changed by somebody else (back / forward, a router)", () =>
    quiet(() => {
      const store = createLocationStore(createQueryParams(fast));
      const seen: string[] = [];
      store.subscribe((params) => seen.push(params.text));
      store.setParam("text", "a");

      window.budget.limit = 1;
      store.setParam("text", "ab"); // waits
      assert.strictEqual(store.getParams().text, "ab");

      // the user pressed back: the address bar is another url now
      window.budget.limit = Infinity;
      window.history.pushState(null, "", "/page?x=1&t=from-history");
      window.dispatchEvent(new Event("popstate"));

      assert.strictEqual(isWaitingToWrite(), false);
      assert.strictEqual(store.getParams().text, "from-history", "the state is what the address bar says");
      assert.deepStrictEqual(seen, ["a", "ab", "from-history"]);

      mock.timers.tick(5000);
      assert.strictEqual(window.location.search, "?x=1&t=from-history", "the waiting value was never written");
    }));

  it("dropped when the address bar changed without any event: checked once more right before writing", () =>
    quiet(() => {
      const store = createLocationStore(createQueryParams(fast));
      window.budget.limit = 0;
      store.setParam("text", "waiting");

      // a router changed the url and nobody told us
      window.budget.limit = Infinity;
      window.history.pushState(null, "", "/other-page?y=2");

      mock.timers.tick(1000);
      assert.strictEqual(
        window.location.href,
        "http://localhost/other-page?y=2",
        "our value did not land on another page",
      );
      assert.strictEqual(isWaitingToWrite(), false);
    }));

  it("dropped when the store is not used any more (the component was unmounted)", () =>
    quiet(() => {
      const store = createLocationStore(createQueryParams(fast));
      const off = store.subscribe(() => {});

      window.budget.limit = 0;
      store.setParam("text", "typed just before leaving");
      assert.strictEqual(isWaitingToWrite(), true);

      off(); // the last listener is gone
      assert.strictEqual(isWaitingToWrite(), false);

      window.budget.limit = Infinity;
      mock.timers.tick(5000);
      assert.strictEqual(window.location.search, "?x=1", "nothing was written after the component was gone");
    }));

  it("a refused push of a fastChanging param is kept too, and written by the retry as a replace", () =>
    quiet(() => {
      const store = createLocationStore(
        createQueryParams({
          page: { default: 1, key: "p", history: "push", fastChanging: true, encode: String, decode: Number },
        }),
      );
      window.budget.limit = 0;
      store.setParam("page", 2);
      assert.strictEqual(store.getParams().page, 2, "kept as a waiting value like any fastChanging param");
      window.budget.limit = Infinity;
      mock.timers.tick(1000);
      assert.strictEqual(window.location.search, "?x=1&p=2");
      assert.strictEqual(window.entries.length, 1, "written by the retry as a replace: no half made history entries");
    }));
});

describe("createMemoryLocation: the query string in a variable, no browser", () => {
  beforeEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("read, write, subscribe - the same store api", () => {
    const location = createMemoryLocation("?x=1&t=abc");
    const store = createLocationStore(createQueryParams(config, undefined, { location }));

    assert.deepStrictEqual(store.getParams(), { text: "abc", tags: [], open: false });

    const calls: string[] = [];
    store.subscribe((params) => calls.push(params.text));

    store.setParam("text", "a:b");
    assert.strictEqual(location.getSearch(), "?x=1&t=a:b");
    store.setParams({ open: true, text: null });
    assert.strictEqual(location.getSearch(), "?x=1&o=1");
    assert.deepStrictEqual(calls, ["a:b", ""]);

    // changed from outside
    location.setSearch("x=1&t=outside", "replace");
    assert.deepStrictEqual(calls, ["a:b", "", "outside"]);

    store.remove();
    assert.strictEqual(location.getSearch(), "?x=1");
  });

  it("two configs on one location don't disturb each other", () => {
    const location = createMemoryLocation();
    const a = createLocationStore(createQueryParams({ text: { ...def, key: "a" } }, undefined, { location }));
    const b = createLocationStore(createQueryParams({ text: { ...def, key: "b" } }, undefined, { location }));
    const calls: string[] = [];
    a.subscribe(() => calls.push("a"));
    b.subscribe(() => calls.push("b"));

    a.setParam("text", "1");
    b.setParam("text", "2");
    assert.strictEqual(location.getSearch(), "?a=1&b=2");
    assert.deepStrictEqual(calls, ["a", "b"]);
  });

  it("separate locations are separate states", () => {
    const one = createMemoryLocation("?t=one");
    const two = createMemoryLocation("?t=two");
    const first = createLocationStore(createQueryParams(config, undefined, { location: one }));
    const second = createLocationStore(createQueryParams(config, undefined, { location: two }));
    first.setParam("text", "changed");
    assert.strictEqual(second.getParams().text, "two");
    assert.strictEqual(two.getSearch(), "?t=two");
  });
});

describe("createHashLocation: the query string inside the hash (hash router)", () => {
  let window: ReturnType<typeof fakeWindow>;

  beforeEach(() => {
    window = fakeWindow("?server=1", "#/users/5?x=1&t=abc");
  });

  it("reads and writes only the part of the hash after ?", () => {
    const store = createLocationStore(createQueryParams(config, undefined, { location: createHashLocation() }));
    assert.deepStrictEqual(store.getParams(), { text: "abc", tags: [], open: false });

    store.setParam("text", "a:b");
    assert.strictEqual(window.location.href, "http://localhost/page?server=1#/users/5?x=1&t=a:b");

    store.setParams({ text: null, open: true });
    assert.strictEqual(window.location.hash, "#/users/5?x=1&o=1");

    store.remove();
    assert.strictEqual(window.location.hash, "#/users/5?x=1");
    assert.strictEqual(window.location.search, "?server=1", "the real query string is not touched");
  });

  it("hash without a query, and no hash at all", () => {
    window = fakeWindow("", "#/users");
    const store = createLocationStore(createQueryParams(config, undefined, { location: createHashLocation() }));
    assert.strictEqual(store.getParams().text, "");
    store.setParam("text", "a");
    assert.strictEqual(window.location.hash, "#/users?t=a");

    window = fakeWindow("", "");
    store.setParam("text", "b");
    assert.strictEqual(window.location.hash, "#?t=b");
  });

  it("the router changes the hash: subscribers are told (hashchange)", () => {
    const store = createLocationStore(createQueryParams(config, undefined, { location: createHashLocation() }));
    const calls: string[] = [];
    store.subscribe((params) => calls.push(params.text));

    window.history.pushState(null, "", "/page?server=1#/users/6?t=six");
    window.dispatchEvent(new Event("hashchange"));
    assert.deepStrictEqual(calls, ["six"]);
  });
});
