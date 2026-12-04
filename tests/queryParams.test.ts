import assert from "node:assert";
import { describe, it } from "node:test";

import fs from "node:fs";

import {
  createQueryParams,
  extractSearchParams,
  stringifySearchParams,
  VERSION,
} from "../queryparams/core/queryParams.ts";

/**
 * pnpm test
 */
const config = {
  text: { default: "", key: "t", encode: (v: string) => v, decode: (v: string) => v },
  list: {
    default: [] as string[],
    key: "m",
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
    text: { default: "", key: "t", encode: (v: string) => v, decode: (v: string) => v },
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

describe("decode keeps the identity of values while the raw string is the same", () => {
  const qp = createQueryParams(config, (key, i: number) => `${key}-${i}`);

  it("the same array until its key changes, a new one after remove()", () => {
    const first = qp.decode('m-1=["a"]&x=1', 1).list;
    assert.strictEqual(qp.decode('m-1=["a"]&x=2&t-1=abc', 1).list, first, "other keys changed");
    assert.notStrictEqual(qp.decode('m-1=["b"]', 1).list, first, "own key changed");

    const again = qp.decode('m-1=["a"]', 1).list;
    assert.strictEqual(qp.decode('m-1=["a"]', 1).list, again);
    // remove() forgets the decoded values of that instance (the cache does not grow forever)
    qp.remove('m-1=["a"]', 1);
    assert.notStrictEqual(qp.decode('m-1=["a"]', 1).list, again);
    assert.deepStrictEqual(qp.decode('m-1=["a"]', 1).list, ["a"]);
  });
});

describe("one state = one url: governed keys are written in the order of the config", () => {
  const def = { default: "", encode: (v: string) => v, decode: (v: string) => v };
  const order = { text: { ...def, key: "t" }, radio: { ...def, key: "r" }, multi: { ...def, key: "m" } };

  it("the order in which the values were set does not matter", () => {
    const qp = createQueryParams(order);
    const a = qp.apply(qp.apply(qp.apply("", { text: "1" }), { radio: "2" }), { multi: "3" });
    const b = qp.apply(qp.apply(qp.apply("", { multi: "3" }), { radio: "2" }), { text: "1" });
    assert.strictEqual(a.toString(), "t=1&r=2&m=3");
    assert.strictEqual(b.toString(), "t=1&r=2&m=3");
  });

  it("a url written in another order is normalised by the first write", () => {
    const qp = createQueryParams(order);
    assert.strictEqual(qp.apply("m=3&t=1", { radio: "2" }).toString(), "t=1&r=2&m=3");
  });

  it("foreign keys keep their places, governed keys stay together where the first of them was", () => {
    const qp = createQueryParams(order);
    assert.strictEqual(qp.apply("a=1&m=3&b=2&t=1&c=3", { radio: "2" }).toString(), "a=1&t=1&r=2&m=3&b=2&c=3");
    assert.strictEqual(qp.apply("a=1&b=2", { radio: "2" }).toString(), "a=1&b=2&r=2", "none yet: at the end");
    assert.strictEqual(qp.apply("a=1&m=3&b=2", { multi: "" }).toString(), "a=1&b=2", "last one removed");
    assert.strictEqual(qp.apply("b=2&a=1", {}).toString(), "b=2&a=1", "foreign keys are never sorted");
  });

  it("instances are ordered separately, each stays at its place", () => {
    const qp = createQueryParams(order, (key, i: number) => `${key}-${i}`);
    assert.strictEqual(qp.apply("m-2=x&m-1=y", { text: "a" }, 1).toString(), "m-2=x&t-1=a&m-1=y");
    assert.strictEqual(qp.apply("m-2=x&t-1=a&m-1=y", { text: "b" }, 2).toString(), "t-2=b&m-2=x&t-1=a&m-1=y");
  });
});

describe("default is recognised by its encoded form", () => {
  it("values JSON can't compare: Set, object with keys in another order", () => {
    const qp = createQueryParams({
      set: {
        default: new Set<number>(),
        encode: (v: Set<number>) => [...v].sort().join(","),
        decode: (v: string) => new Set(v.split(",").filter(Boolean).map(Number)),
      },
      range: {
        default: { from: 1, to: 2 } as { from: number; to: number },
        encode: (v: { from: number; to: number }) => `${v.from}-${v.to}`,
        decode: (v: string) => ({ from: Number(v.split("-")[0]), to: Number(v.split("-")[1]) }),
      },
    });

    assert.strictEqual(qp.apply("", { set: new Set([2, 1]) }).toString(), "set=1,2", "a Set is written");
    assert.strictEqual(qp.apply("set=1,2", { set: new Set() }).toString(), "", "empty Set is the default");
    assert.strictEqual(qp.apply("x=1", { range: { to: 2, from: 1 } }).toString(), "x=1", "same value, other key order");
    assert.strictEqual(qp.apply("", { range: { from: 1, to: 3 } }).toString(), "range=1-3");

    assert.deepStrictEqual(qp.diff("set=1,2&range=1-2"), { set: new Set([1, 2]) }, "range in the url equals default");
  });
});

describe("decode which throws", () => {
  const strict = {
    n: {
      default: 0,
      encode: String,
      decode: (v: string) => {
        if (!/^\d+$/.test(v)) throw new Error(`not a number: ${v}`);
        return Number(v);
      },
    },
    text: { default: "", encode: (v: string) => v, decode: (v: string) => v },
  };

  it("gives the default of that param, other params are not affected", () => {
    const qp = createQueryParams(strict);
    assert.deepStrictEqual(qp.decode("n=abc&text=hello"), { n: 0, text: "hello" });
    assert.deepStrictEqual(qp.diff("n=abc&text=hello"), { text: "hello" });
    assert.deepStrictEqual(qp.decode("n=5"), { n: 5, text: "" });
  });

  it("onError is called once per bad value", () => {
    const errors: string[] = [];
    const qp = createQueryParams(strict, undefined, {
      onError: (name, raw, error) => errors.push(`${name}|${raw}|${(error as Error).message}`),
    });
    qp.decode("n=abc");
    qp.decode("n=abc&text=x");
    assert.deepStrictEqual(errors, ["n|abc|not a number: abc"]);
    qp.decode("n=def");
    assert.strictEqual(errors.length, 2);
  });
});

describe("mistakes in the config are reported when it is created", () => {
  const def = { default: "", encode: (v: string) => v, decode: (v: string) => v };

  it("two params with the same url key", () => {
    assert.throws(
      () => createQueryParams({ text: { ...def, key: "t" }, title: { ...def, key: "t" } }),
      /params "text" and "title" use the same key in the url: "t"/,
    );
  });

  it("key of one param equal to the name of another", () => {
    assert.throws(() => createQueryParams({ t: def, text: { ...def, key: "t" } }), /"t" and "text"/);
  });

  it("empty key", () => {
    assert.throws(() => createQueryParams({ text: { ...def, key: "" } }), /param "text" has an empty "key"/);
  });
});

describe("remove", () => {
  const qp = createQueryParams(config, (key, i: number) => `${key}-${i}`);

  it("removes only governed keys of given ctx", () => {
    assert.strictEqual(qp.remove("?t-1=one&t-2=two&flag-2=0&x=1", 2).toString(), "t-1=one&x=1");
  });
});

describe("stringifySearchParams: , or : at the very end stays encoded", () => {
  const one = (value: string, key = "t") => {
    const params = new URLSearchParams();
    params.set(key, value);
    return stringifySearchParams(params);
  };

  it("only the last character of the whole query string", () => {
    assert.strictEqual(one("see this:"), "t=see+this%3A");
    assert.strictEqual(one("a,b,"), "t=a,b%2C");
    assert.strictEqual(one("a:b,c"), "t=a:b,c", "not at the end: readable");
    assert.strictEqual(one("a,,"), "t=a,%2C");
    assert.strictEqual(one(","), "t=%2C");
    assert.strictEqual(one("https://github.com/a/b/"), "t=https://github.com/a/b/", "slash at the end is kept");
  });

  it("a value in the middle of the url can end with them", () => {
    const params = new URLSearchParams("a=x%3A&b=y");
    assert.strictEqual(stringifySearchParams(params), "a=x:&b=y");
  });

  it("round trip", () => {
    for (const value of ["see this:", "a,b,", ":", ",,", "a:b,c/d", "x/"]) {
      assert.strictEqual(new URLSearchParams(one(value)).get("t"), value);
    }
  });

  it("the library writes it that way", () => {
    const qp = createQueryParams({
      text: { default: "", key: "t", encode: (v: string) => v, decode: (v: string) => v },
    });
    assert.strictEqual(qp.apply("x=1", { text: "list:" }).toString(), "x=1&t=list%3A");
    assert.strictEqual(qp.apply("", { text: "list:" }).toString() + "", "t=list%3A");
    assert.strictEqual(qp.decode("t=list%3A").text, "list:");
    assert.strictEqual(qp.decode("t=list:").text, "list:", "the readable form is still understood");
  });
});

describe("createQueryParams - without keyFn", () => {
  const qp = createQueryParams(config);

  it("urlKey uses key and falls back to the name", () => {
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

  it("separate drops foreign keys, result is in the order of the config", () => {
    assert.strictEqual(qp.separate("?x=1&flag=0&t=abc").toString(), "t=abc&flag=0");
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
  const qp = createQueryParams(config, (key, i: number) => `${key}-${i}`);

  it("urlKeys are indexed", () => {
    assert.deepStrictEqual(qp.urlKeys(2), ["t-2", "m-2", "flag-2"]);
  });

  it("instances do not see each other", () => {
    const search = "?t-1=one&t-2=two&flag-2=0";
    assert.deepStrictEqual(qp.decode(search, 1), { text: "one", list: [], flag: true });
    assert.deepStrictEqual(qp.decode(search, 2), { text: "two", list: [], flag: false });
    assert.strictEqual(qp.separate(search, 2).toString(), "t-2=two&flag-2=0");
  });

  it("apply changes only own keys", () => {
    assert.strictEqual(qp.apply("?t-1=one&t-2=two", { text: "", flag: false }, 2).toString(), "t-1=one&flag-2=0");
  });
});

describe("VERSION", () => {
  it("is the version declared in SKILL.md", () => {
    const skill = fs.readFileSync(new URL("../queryparams/SKILL.md", import.meta.url), "utf8");
    assert.strictEqual(skill.match(/^\s*version:\s*"([^"]+)"/m)?.[1], VERSION);
  });
});
