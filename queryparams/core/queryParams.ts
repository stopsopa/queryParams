import { mergeURLSearchParams } from "./toolsURLSearchParams.ts";

/**
 * Framework-free core of the library: typed values stored in the URL query string.
 * No React, no DOM - only URLSearchParams. Everything here is a pure function.
 *
 * const qp = createQueryParams(
 *   {
 *     text:  { default: "",    getParam: "t", encode: (v) => v, decode: (v) => v },
 *     open:  { default: false, getParam: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
 *   },
 *   (key, i?: number) => `${key}-${i}`, // optional: final url key, here "t-1", "o-1"
 * );
 *
 * qp.decode("?t-1=abc&x=1", 1);                    // { text: "abc", open: false }
 * qp.apply("?t-1=abc&x=1", { open: true }, 1);     // URLSearchParams "t-1=abc&x=1&o-1=1"
 * qp.apply("?t-1=abc&x=1", { text: "" }, 1);       // URLSearchParams "x=1"  (default -> key removed)
 */

// ─── Types ───────────────────────────────────────────────────────────────────

export type ParamDef<T> = {
  /** value used when the key is not present in the url; its type is the type of the param */
  default: T;
  /** key used in the url; when omitted the name of the param in the config is used */
  getParam?: string;
  encode: (value: T) => string;
  decode: (value: string) => T;
};

export type ParamConfig<C> = { [K in keyof C]: ParamDef<C[K]> };

/** builds the final url key from the base key and a context (usually an index of a repeated component) */
export type KeyFn<Ctx> = (key: string, ctx?: Ctx) => string;

/** null resets the param to its default (removes the key from the url), undefined is ignored */
export type ParamUpdates<C> = { [K in keyof C]?: C[K] | null };

export type SearchInput = string | URLSearchParams;

// ─── extractSearchParams ─────────────────────────────────────────────────────

/**
 * Accepts any url-like input and returns a new URLSearchParams (never the passed instance):
 *   - full url:       "http://example.com/path?foo=bar#hash"
 *   - path:           "/path?foo=bar#hash"
 *   - query only:     "?foo=bar"
 *   - bare pairs:     "foo=bar&baz=qux"
 *   - URLSearchParams
 */
export function extractSearchParams(input: SearchInput): URLSearchParams {
  if (typeof input !== "string") {
    return new URLSearchParams(input);
  }

  const withoutHash = input.split("#")[0];

  const questionMark = withoutHash.indexOf("?");

  if (questionMark !== -1) {
    return new URLSearchParams(withoutHash.slice(questionMark + 1));
  }

  // no "?" at all: it is either url/path without query or bare "a=b&c=d" pairs
  if (withoutHash.startsWith("/") || /^[a-z][a-z0-9+.-]*:\/\//i.test(withoutHash)) {
    return new URLSearchParams();
  }

  return new URLSearchParams(withoutHash);
}

// ─── Factory ─────────────────────────────────────────────────────────────────

export type QueryParams<C, Ctx = unknown> = {
  /** final url key of one param, e.g. urlKey("text", 1) -> "t-1" */
  urlKey: (name: keyof C, ctx?: Ctx) => string;
  /** all url keys governed by this config for given ctx */
  urlKeys: (ctx?: Ctx) => string[];
  /** only governed keys, sorted. Foreign keys are dropped from the result. */
  separate: (search: SearchInput, ctx?: Ctx) => URLSearchParams;
  /** decoded and typed values, defaults filled in */
  decode: (search: SearchInput, ctx?: Ctx) => C;
  /** only the params whose value differs from its default */
  diff: (search: SearchInput, ctx?: Ctx) => Partial<C>;
  /**
   * Returns NEW URLSearchParams with updates applied. Input is not mutated.
   * Value equal to default (or null) removes the key. Foreign keys are kept untouched.
   */
  apply: (search: SearchInput, updates: ParamUpdates<C>, ctx?: Ctx) => URLSearchParams;
};

export default function createQueryParams<C extends Record<string, unknown>, Ctx = unknown>(
  config: ParamConfig<C>,
  keyFn?: KeyFn<Ctx>,
): QueryParams<C, Ctx> {
  const names = Object.keys(config) as (keyof C & string)[];

  function isDefault<K extends keyof C>(name: K, value: C[K]): boolean {
    return JSON.stringify(value) === JSON.stringify(config[name].default);
  }

  function urlKey(name: keyof C, ctx?: Ctx): string {
    const base = config[name].getParam ?? (name as string);
    return keyFn ? keyFn(base, ctx) : base;
  }

  function urlKeys(ctx?: Ctx): string[] {
    return names.map((name) => urlKey(name, ctx));
  }

  function separate(search: SearchInput, ctx?: Ctx): URLSearchParams {
    return mergeURLSearchParams(new URLSearchParams(), urlKeys(ctx), extractSearchParams(search));
  }

  function decode(search: SearchInput, ctx?: Ctx): C {
    const params = extractSearchParams(search);
    const result = {} as C;
    for (const name of names) {
      const raw = params.get(urlKey(name, ctx));
      result[name] = raw !== null ? config[name].decode(raw) : config[name].default;
    }
    return result;
  }

  function diff(search: SearchInput, ctx?: Ctx): Partial<C> {
    const all = decode(search, ctx);
    const result: Partial<C> = {};
    for (const name of names) {
      if (!isDefault(name, all[name])) {
        result[name] = all[name];
      }
    }
    return result;
  }

  function apply(search: SearchInput, updates: ParamUpdates<C>, ctx?: Ctx): URLSearchParams {
    const next = extractSearchParams(search);
    for (const name of names) {
      const value = updates[name];
      if (value === undefined) {
        continue;
      }
      const key = urlKey(name, ctx);
      if (value === null || isDefault(name, value)) {
        next.delete(key);
      } else {
        next.set(key, config[name].encode(value));
      }
    }
    return next;
  }

  return { urlKey, urlKeys, separate, decode, diff, apply };
}
