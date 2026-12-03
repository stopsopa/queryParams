import assert from "node:assert";
import { describe, it } from "node:test";

import { createElement } from "react";
import { renderToString } from "react-dom/server";

import { createMemoryLocation } from "../queryparams/core/locationStore.ts";
import { createUseQueryParams, useLocationSearch } from "../queryparams/react/useQueryParams.ts";

/**
 * pnpm test
 *
 * The React hook rendered on the server (no browser, no DOM).
 */
const config = {
  text: { default: "", getParam: "t", encode: (v: string) => v, decode: (v: string) => v },
  open: { default: false, getParam: "o", encode: (v: boolean) => (v ? "1" : "0"), decode: (v: string) => v === "1" },
};

describe("useQueryParams rendered on the server", () => {
  it("address bar (the default): there is none on the server, so defaults", () => {
    const { useQueryParams } = createUseQueryParams(config);

    function Component() {
      const { params, diff } = useQueryParams();
      return createElement("p", null, JSON.stringify({ params, diff }));
    }

    assert.strictEqual(
      renderToString(createElement(Component)),
      "<p>{&quot;params&quot;:{&quot;text&quot;:&quot;&quot;,&quot;open&quot;:false},&quot;diff&quot;:{}}</p>",
    );
  });

  it("memory location with the query string of the request: real values", () => {
    const location = createMemoryLocation("?t=abc&o=1&foreign=1");
    const { useQueryParams } = createUseQueryParams(config, undefined, { location });

    function Component() {
      const { params, searchParams } = useQueryParams();
      const search = useLocationSearch(location);
      return createElement("p", null, `${params.text}|${params.open}|${searchParams}|${search}`);
    }

    assert.strictEqual(
      renderToString(createElement(Component)),
      "<p>abc|true|t=abc&amp;o=1|?t=abc&amp;o=1&amp;foreign=1</p>",
    );
  });

  it("repeated components: each index reads its own keys", () => {
    const location = createMemoryLocation("?t-1=one&t-2=two&o-2=1");
    const { useQueryParams } = createUseQueryParams(config, (key, i: number) => `${key}-${i}`, { location });

    function Item({ i }: { i: number }) {
      const { params } = useQueryParams(i);
      return createElement("li", null, `${params.text}:${params.open}`);
    }

    assert.strictEqual(
      renderToString(createElement("ul", null, createElement(Item, { i: 1 }), createElement(Item, { i: 2 }))),
      "<ul><li>one:false</li><li>two:true</li></ul>",
    );
  });
});
