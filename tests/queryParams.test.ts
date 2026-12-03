import assert from "node:assert";
import { describe, it } from "node:test";

import createQueryParams, { extractSearchParams, stringifySearchParams } from "../queryparams/core/queryParams.ts";

/**
 * pnpm test
 */
const config = {
  text: { default: "", getParam: "t", encode: (v: string) => v, decode: (v: string) => v },
  list: {
    default: [] as string[],
    getParam: "m",
    encode: (v: string[]) => JSON.stringify(v),
    decode: (v: string): string[] => JSON.parse(v),
  },
  flag: { default: true, encode: (v: boolean) => (v ? "1" : "0"), decode: (v: string) => v === "1" },
};

describe("extractSearchParams", () => {
  const cases: [string, string][] = [
    ["http://example.com/path?foo=bar&a=1#hash", "foo=bar&a=1"],
    ["/path?foo=bar#hash", "foo=bar"],
    ["?foo=bar", "foo=bar"],
    ["foo=bar&baz=qux", "foo=bar&baz=qux"],
    ["", ""],
    ["?", ""],
    ["/path", ""],
    ["http://example.com/path", ""],
    ["http://example.com/path#a=b", ""],
  ];
  for (const [input, expected] of cases) {
    it(`"${input}" -> "${expected}"`, () => {
      assert.strictEqual(extractSearchParams(input).toString(), expected);
    });
  }

  it("returns a copy of URLSearchParams", () => {
    const input = new URLSearchParams("a=1");
    const output = extractSearchParams(input);
    output.set("a", "2");
    assert.strictEqual(input.toString(), "a=1");
  });
});

describe("stringifySearchParams", () => {
  it("keeps : , / readable", () => {
    const params = new URLSearchParams();
    params.set("fields", "abc:ABC,def:DEF");
    params.set("project", "https://github.com/a/b");
    assert.strictEqual(params.toString(), "fields=abc%3AABC%2Cdef%3ADEF&project=https%3A%2F%2Fgithub.com%2Fa%2Fb");
    assert.strictEqual(stringifySearchParams(params), "fields=abc:ABC,def:DEF&project=https://github.com/a/b");
  });

  it("everything else stays encoded", () => {
    const params = new URLSearchParams();
    params.set("a", "x&y=z #?+ %");
    assert.strictEqual(stringifySearchParams(params), params.toString());
  });

  it("round trip gives exactly the same values, also for literal %3A %2C %2F and in keys", () => {
    const params = new URLSearchParams();
    params.set("a", "%3A %2C %2F : , / %253A");
    params.set("k:e,y/", '["a","b"]');
    params.append("k:e,y/", "second");
    const string = stringifySearchParams(params);
    assert.strictEqual(string.includes("%253A"), true);
    assert.deepStrictEqual([...new URLSearchParams(string)], [...params]);
  });
});

describe("readable toString() of everything the library returns", () => {
  const qp = createQueryParams({
    text: { default: "", getParam: "t", encode: (v: string) => v, decode: (v: string) => v },
  });

  it("apply, separate, remove, extractSearchParams", () => {
    assert.strictEqual(qp.apply("x=1", { text: "a:b,c/d" }).toString(), "x=1&t=a:b,c/d");
    assert.strictEqual(`${qp.apply("", { text: "a:b,c/d" })}`, "t=a:b,c/d");
    assert.strictEqual(qp.separate("x=1&t=a%3Ab%2Cc%2Fd").toString(), "t=a:b,c/d");
    assert.strictEqual(qp.remove("x=a%3Ab&t=1").toString(), "x=a:b");
    assert.strictEqual(extractSearchParams("?x=a%3Ab%2Cc%2Fd").toString(), "x=a:b,c/d");
    assert.strictEqual(extractSearchParams(new URLSearchParams("x=a%3Ab")).toString(), "x=a:b");
  });

  it("is still URLSearchParams", () => {
    const next = qp.apply("", { text: "a:b" });
    assert.strictEqual(next instanceof URLSearchParams, true);
    assert.strictEqual(next.get("t"), "a:b");
    next.set("y", "1/2");
    assert.strictEqual(next.toString(), "t=a:b&y=1/2");
    // copy made by hand is a plain one again
    assert.strictEqual(new URLSearchParams(next).toString(), "t=a%3Ab&y=1%2F2");
  });
});

describe("remove", () => {
  const qp = createQueryParams(config, (key, i?: number) => `${key}-${i}`);

  it("removes only governed keys of given ctx", () => {
    assert.strictEqual(qp.remove("?t-1=one&t-2=two&flag-2=0&x=1", 2).toString(), "t-1=one&x=1");
  });
});

describe("createQueryParams - without keyFn", () => {
  const qp = createQueryParams(config);

  it("urlKey uses getParam and falls back to the name", () => {
    assert.deepStrictEqual(qp.urlKeys(), ["t", "m", "flag"]);
  });

  it("decode fills defaults", () => {
    assert.deepStrictEqual(qp.decode(""), { text: "", list: [], flag: true });
  });

  it("decode reads values", () => {
    assert.deepStrictEqual(qp.decode('?t=abc&m=["a","b"]&flag=0&x=1'), { text: "abc", list: ["a", "b"], flag: false });
  });

  it("diff returns only non default values", () => {
    assert.deepStrictEqual(qp.diff("?t=abc&flag=1&m=[]"), { text: "abc" });
  });

  it("separate drops foreign keys and sorts", () => {
    assert.strictEqual(qp.separate("?x=1&t=abc&flag=0").toString(), "flag=0&t=abc");
  });

  it("apply sets values and keeps foreign keys", () => {
    assert.strictEqual(qp.apply("?x=1", { text: "abc", flag: false }).toString(), "x=1&t=abc&flag=0");
  });

  it("apply removes key when value is default", () => {
    assert.strictEqual(
      qp.apply("?x=1&t=abc&flag=0&m=%5B%22a%22%5D", { text: "", flag: true, list: [] }).toString(),
      "x=1",
    );
  });

  it("apply: null resets, undefined is ignored", () => {
    assert.strictEqual(qp.apply("?t=abc&flag=0", { text: null, flag: undefined }).toString(), "flag=0");
  });

  it("apply does not mutate the input", () => {
    const input = new URLSearchParams("t=abc");
    qp.apply(input, { text: "def" });
    assert.strictEqual(input.toString(), "t=abc");
  });

  it("apply ignores keys not present in the config", () => {
    assert.strictEqual(qp.apply("", { nope: "x" } as never).toString(), "");
  });
});

describe("createQueryParams - with keyFn", () => {
  const qp = createQueryParams(config, (key, i?: number) => `${key}-${i}`);

  it("urlKeys are indexed", () => {
    assert.deepStrictEqual(qp.urlKeys(2), ["t-2", "m-2", "flag-2"]);
  });

  it("instances do not see each other", () => {
    const search = "?t-1=one&t-2=two&flag-2=0";
    assert.deepStrictEqual(qp.decode(search, 1), { text: "one", list: [], flag: true });
    assert.deepStrictEqual(qp.decode(search, 2), { text: "two", list: [], flag: false });
    assert.strictEqual(qp.separate(search, 2).toString(), "flag-2=0&t-2=two");
  });

  it("apply changes only own keys", () => {
    assert.strictEqual(qp.apply("?t-1=one&t-2=two", { text: "", flag: false }, 2).toString(), "t-1=one&flag-2=0");
  });
});
