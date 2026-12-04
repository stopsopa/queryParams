import assert from "node:assert";
import { beforeEach, describe, it } from "node:test";

import { JSDOM } from "jsdom";

/**
 * pnpm test
 *
 * The React hook in a browser-like environment (jsdom): what happens AFTER the first render.
 * jsdom has to be installed as globals before react-dom is loaded, hence the dynamic imports.
 */
const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/page" });

Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  Event: dom.window.Event, // the library does "new Event(...)": it has to be the one of this window
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const { createMemoryLocation, navigate } = await import("../queryparams/core/locationStore.ts");
const { createUseQueryParams, useLocationSearch } = await import("../queryparams/react/useQueryParams.ts");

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

/** renders the element into a new container, returns function which unmounts it */
async function render(element: ReturnType<typeof createElement>) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return {
    container,
    unmount: () => act(async () => root.unmount()),
  };
}

describe("useQueryParams in the browser (memory location)", () => {
  it("rerenders for its own keys only", async () => {
    const location = createMemoryLocation("?t=abc");
    const { useQueryParams } = createUseQueryParams(config, undefined, { location });

    let renders = 0;
    function Component() {
      renders += 1;
      return createElement("p", null, useQueryParams().params.text);
    }

    const { container, unmount } = await render(createElement(Component));
    assert.strictEqual(container.textContent, "abc");
    assert.strictEqual(renders, 1);

    await act(async () => location.setSearch("t=abc&foreign=1", "replace"));
    assert.strictEqual(renders, 1, "a foreign key changed: no render");

    await act(async () => location.setSearch("t=def&foreign=1", "replace"));
    assert.strictEqual(container.textContent, "def");
    assert.strictEqual(renders, 2, "own key changed: one render");

    await unmount();
  });

  it("setters and params keep their identity, setters work, two setParam calls in a row accumulate", async () => {
    const location = createMemoryLocation("?g=a,b");
    const { useQueryParams } = createUseQueryParams(config, undefined, { location });

    const seen: ReturnType<typeof useQueryParams>[] = [];
    function Component() {
      const result = useQueryParams();
      seen.push(result);
      return createElement("p", null, JSON.stringify(result.params));
    }

    const { container, unmount } = await render(createElement(Component));

    await act(async () => {
      // the classic trap of a hook with its own copy of the state: the second call must see the first
      seen[0].setParam("text", "abc");
      seen[0].setParam("open", true);
    });

    assert.strictEqual(location.getSearch(), "?t=abc&g=a,b&o=1");
    assert.strictEqual(container.textContent, '{"text":"abc","tags":["a","b"],"open":true}');

    const first = seen[0];
    const last = seen[seen.length - 1];
    assert.strictEqual(last.setParam, first.setParam);
    assert.strictEqual(last.setParams, first.setParams);
    assert.strictEqual(last.remove, first.remove);
    assert.notStrictEqual(last.params, first.params);
    assert.strictEqual(last.params.tags, first.params.tags, "tags did not change in the url: the same array");
    assert.deepStrictEqual(last.diff, { text: "abc", tags: ["a", "b"], open: true });
    assert.strictEqual(last.searchParams.toString(), "t=abc&g=a,b&o=1");

    await act(async () => last.setParams({ text: null, tags: [] }));
    assert.strictEqual(location.getSearch(), "?o=1");

    await act(async () => last.remove());
    assert.strictEqual(location.getSearch(), "");
    assert.strictEqual(container.textContent, '{"text":"","tags":[],"open":false}');

    await unmount();
  });

  it("repeated components: typing in one does not rerender the other, remove() deletes one", async () => {
    const location = createMemoryLocation("?t-1=one&t-2=two&x=1");
    const { useQueryParams } = createUseQueryParams(config, (key, i: number) => `${key}-${i}`, { location });

    const renders: Record<number, number> = { 1: 0, 2: 0 };
    const api: Record<number, ReturnType<typeof useQueryParams>> = {};

    function Item({ i }: { i: number }) {
      renders[i] += 1;
      api[i] = useQueryParams(i);
      return createElement("li", null, api[i].params.text);
    }

    const { container, unmount } = await render(
      createElement("ul", null, createElement(Item, { i: 1 }), createElement(Item, { i: 2 })),
    );
    assert.strictEqual(container.textContent, "onetwo");

    await act(async () => api[1].setParam("text", "ONE"));
    assert.strictEqual(container.textContent, "ONEtwo");
    assert.deepStrictEqual(renders, { 1: 2, 2: 1 });

    await act(async () => api[2].remove());
    assert.strictEqual(location.getSearch(), "?t-1=ONE&x=1");
    assert.deepStrictEqual(renders, { 1: 2, 2: 2 });

    await unmount();
  });

  it("two components using the same hook show the same state", async () => {
    const location = createMemoryLocation();
    const { useQueryParams } = createUseQueryParams(config, undefined, { location });

    let set: ReturnType<typeof useQueryParams>["setParam"] = () => {};
    function Input() {
      set = useQueryParams().setParam;
      return null;
    }
    function Output() {
      return createElement("p", null, useQueryParams().params.text);
    }

    const { container, unmount } = await render(
      createElement("div", null, createElement(Input), createElement(Output)),
    );
    await act(async () => set("text", "shared"));
    assert.strictEqual(container.textContent, "shared");

    await unmount();
  });

  it("after unmount nothing listens to the location any more", async () => {
    let subscribed = 0;
    const memory = createMemoryLocation();
    const location = {
      ...memory,
      subscribe(listener: () => void) {
        subscribed += 1;
        const off = memory.subscribe(listener);
        return () => {
          subscribed -= 1;
          off();
        };
      },
    };
    const { useQueryParams } = createUseQueryParams(config, undefined, { location });

    function Component() {
      return createElement("p", null, useQueryParams().params.text);
    }

    const { unmount } = await render(createElement(Component));
    assert.strictEqual(subscribed, 1);
    await unmount();
    assert.strictEqual(subscribed, 0);
  });
});

describe("useQueryParams in the browser (address bar - the default)", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/page");
  });

  it("reads and writes window.location, sees changes made by navigate() and by other code after popstate", async () => {
    window.history.replaceState(null, "", "/page?t=abc&x=1#hash");

    const { useQueryParams } = createUseQueryParams({
      text: { ...def, key: "t" },
      page: { default: 1, key: "p", history: "push" as const, encode: String, decode: Number },
    });

    let api = null as unknown as ReturnType<typeof useQueryParams>;
    function Component() {
      api = useQueryParams();
      const search = useLocationSearch();
      return createElement("p", null, `${api.params.text}|${api.params.page}|${search}`);
    }

    const { container, unmount } = await render(createElement(Component));
    assert.strictEqual(container.textContent, "abc|1|?t=abc&x=1");

    await act(async () => api.setParam("text", "a:b"));
    assert.strictEqual(window.location.href, "http://localhost/page?t=a:b&x=1#hash");
    assert.strictEqual(container.textContent, "a:b|1|?t=a:b&x=1");

    // written by something else through the library
    await act(async () => navigate("?t=outside"));
    assert.strictEqual(container.textContent, "outside|1|?t=outside");

    // history: "push" - the back button returns to the previous value
    const entries = window.history.length;
    await act(async () => api.setParam("page", 2));
    assert.strictEqual(window.history.length, entries + 1);
    assert.strictEqual(container.textContent, "outside|2|?t=outside&p=2");

    await act(async () => {
      window.history.back();
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    assert.strictEqual(window.location.search, "?t=outside");
    assert.strictEqual(container.textContent, "outside|1|?t=outside");

    await unmount();
  });
});
