# Suggested changes to the library

Review of the library files only (`queryparams/core/*.ts`, `queryparams/react/*.ts`), not of the demos
or the tooling. Nothing below is implemented: it is a list to pick from.

How to read it:

- Every suggestion has an **Issue** section (what is wrong, with an example) and a **Solution**
  section (exactly what to change and where).
- **Verified** = reproduced by running the code, the output is quoted. **From reading** = concluded
  from the source, not run.
- "Breaking" says whether existing configs / callers would have to change.

Already done and removed from this list:

- the type-only items: one shared `ParamDef` for every flavour with no annotations needed, and the
  index being required by TypeScript once a key function is used (`tests/types.ts`);
- the React redesign: one hook which subscribes to the url instead of two hooks, one of them with its
  own copy of the state. It removed both measured bugs of that copy (second `setParam` in one handler
  losing the first; a write erasing url changes made by anything else), gave `params` and decoded
  values a stable identity, and made the stores notice url changes made by a router
  (`tests/locationStore.test.ts`).

## Summary

| #   | Suggestion                                                           | Kind       | Breaking          |
| --- | -------------------------------------------------------------------- | ---------- | ----------------- |
| 1   | Default check: compare encoded values, not `JSON.stringify`          | bug        | edge cases only   |
| 2   | A `decode` which throws crashes the page                             | robustness | no                |
| 3   | Duplicate url keys in one config are not detected                    | robustness | no                |
| 4   | Same state can give two different urls (order of keys)               | behaviour  | url order changes |
| 5   | Readable url: trailing `,` `:` can be cut off when the url is pasted | risk       | no                |
| 6   | No way to add a history entry (always "replace")                     | feature    | no                |
| 7   | The React hook works only with the query string of the address bar   | limitation | no                |
| 8   | `null` means "reset", so a param can't hold `null`                   | limitation | no                |
| 9   | Repeated keys (`?a=1&a=2`) are not supported                         | limitation | no                |
| 10  | Names                                                                | cleanup    | yes (renames)     |
| 11  | `toolsURLSearchParams.ts` is 119 lines for one used function         | cleanup    | no                |
| 12  | Types for the `.js` files                                            | packaging  | no                |
| 13  | Unit tests for the React hook                                        | tests      | no                |

Recommended first batch: 1, 2, 3. They are small, not breaking and remove real traps.

---

## 1. Default check: compare encoded values, not `JSON.stringify`

Bug. Verified. `core/queryParams.ts`, `isDefault`.

### Issue

"Is this value the default?" is answered with `JSON.stringify(value) === JSON.stringify(default)`.
That is wrong for everything JSON can't represent or orders differently:

```
default: new Set()        apply("", { set: new Set([1, 2]) })   ->  ""        value is never written
default: { a: 1, b: 2 }   apply("", { o: { b: 2, a: 1 } })      ->  "o=1-2"   same value, not recognised as default
```

A `Set`, `Map`, `NaN`, `undefined` inside an object, or an object with keys in another order all go
wrong, silently.

### Solution

Compare what actually goes to the url. Encode every default once when the factory is called and
compare strings:

```ts
const encodedDefault = Object.fromEntries(names.map((name) => [name, config[name].encode(config[name].default)]));

function isDefault(name, value) {
  return config[name].encode(value) === encodedDefault[name];
}
```

It answers exactly the question being asked ("would this produce the same url as the default"), works
for any type and is cheaper than two `JSON.stringify` calls. In `apply` the encoded value can be reused
for `next.set(...)`, so `encode` still runs once per update. Breaking only for a config whose `encode`
is not deterministic.

---

## 2. A `decode` which throws crashes the page

Robustness. Verified. `core/queryParams.ts`, `decode`.

### Issue

```
decode: (v) => { if (!/^\d+$/.test(v)) throw new Error("bad"); return Number(v); }
qp.decode("n=abc")   ->  throws Error: bad
```

The url is user input, and in React this throw happens during render. `SKILL.md` tells the author to
never throw, but the library can simply guarantee it.

### Solution

Catch around the call and fall back to the default:

```ts
let value = config[name].default;
if (raw !== null) {
  try {
    value = config[name].decode(raw);
  } catch (error) {
    onError?.(name, raw, error);
  }
}
```

`onError` is a new optional third argument of `createQueryParams` (an options object:
`{ onError }`), not called by default, so nothing is printed in production and a developer can pass
`console.warn`. Then remove the "do not let decode throw" rule from `SKILL.md` and simplify its
examples (no `try / catch` around `JSON.parse`).

---

## 3. Duplicate url keys in one config are not detected

Robustness. Verified.

### Issue

```
{ a: { getParam: "x", ... }, b: { getParam: "x", ... } }
apply("", { a: "1", b: "2" })  ->  "x=2"        decode("x=2")  ->  { a: "2", b: "2" }
```

Easy to do by accident with one-letter keys, which the skill recommends. An empty `getParam: ""` is
also accepted and becomes an empty key in the url.

### Solution

Check once at the top of `createQueryParams` and throw:

```ts
const seen = new Map<string, string>();
for (const name of names) {
  const key = config[name].getParam ?? name;
  if (key === "") throw new Error(`queryParams: param "${name}" has empty getParam`);
  if (seen.has(key))
    throw new Error(`queryParams: params "${seen.get(key)}" and "${name}" use the same url key "${key}"`);
  seen.set(key, name);
}
```

It runs once per config at module load, so the mistake shows up immediately, on any page using the config.

---

## 4. Same state can give two different urls (order of keys)

Behaviour. Verified.

### Issue

```
set text, then radio   ->  "t=a&r=b"
set radio, then text   ->  "r=b&t=a"
```

`apply` appends a new key at the end, so the url depends on the order in which the user touched the
controls. Two users in the same state share different urls; comparing urls, caching by url and
snapshot tests become unreliable. (`separate` already sorts, so the library is inconsistent with itself.)

### Solution

In `apply`, after the updates, re-insert the governed keys in the order of the config, at the position
of the first governed key (foreign keys keep their places):

```ts
const governed = urlKeys(ctx);
const values = governed.map((key) => [key, next.get(key)] as const).filter(([, value]) => value !== null);
governed.forEach((key) => next.delete(key));
values.forEach(([key, value]) => next.append(key, value));
```

(The simple version above moves governed keys behind the foreign ones; keeping the original position
needs rebuilding the list of entries.) Make `separate` use the same config order instead of
alphabetical. Reading is unaffected; written urls get a different but stable order, so tests which
compare whole query strings have to be updated once.

---

## 5. Readable url: trailing `,` `:` can be cut off when the url is pasted

Risk. Not verified in a specific application. `core/queryParams.ts`, `stringifySearchParams`.

### Issue

```
apply("", { text: "see this:" })  ->  "t=see+this:"       apply("", { text: "a,b," })  ->  "t=a,b,"
```

Chat applications and e-mail clients which turn text into links commonly drop punctuation at the very
end of a url. Before the readable-url change such a value ended with `%3A` / `%2C` and survived.
(`.` at the end has the same problem and was never encoded, so this is not entirely new.)

### Solution

Don't restore the character when it is the last one of the query string. One function, one regex:

```ts
const READABLE: Record<string, string> = { "%3A": ":", "%2C": ",", "%2F": "/" };

export function stringifySearchParams(params: URLSearchParams): string {
  return URLSearchParams.prototype.toString.call(params).replace(/%(?:3A|2C|2F)(?!$)/g, (match) => READABLE[match]);
}
```

`(?!$)` leaves a trailing `%3A` / `%2C` / `%2F` encoded; everywhere else the url stays readable. It also
replaces the three chained `replace` calls with one pass. Add unit tests for a value ending with each
of the three characters.

---

## 6. No way to add a history entry (always "replace")

Feature. From reading. `locationStore.ts`: `navigate` always calls `history.replaceState`, and every
write of the store and of the React hook goes through it.

### Issue

Right for typing into a text field, wrong for things the user expects the back button to undo: page
number, selected tab, opened item.

### Solution

Per param in the config, so call sites don't change:

```ts
page: { default: 1, getParam: "p", history: "push", encode: ..., decode: ... },
```

- `ParamDef` gets optional `history?: "replace" | "push"` (default `"replace"`).
- `apply` stays pure. The store decides: `navigate(search, { history })` gets a second argument and
  calls `history.pushState` when any param changed by that `setParam` / `setParams` call has
  `history: "push"`. The React hook writes through the store, so it needs no change.
- The store already listens to `popstate`, so going back updates stores and components without more work.

---

## 7. The React hook works only with the query string of the address bar

Limitation. `react/useQueryParams.ts`, `core/locationStore.ts`.

### Issue

Reading and writing go through `window.location.search` and `history.replaceState`. That is the
design (the url is the state, nothing is passed in), but it excludes:

- a hash router, which keeps the query inside the hash (`#/path?a=b`);
- a memory router and tests without a browser url;
- showing / editing a query string which is not the page's own.

Also, in a browser without the Navigation API a url change made by a router is noticed only after
`notify()` is called (documented in `SKILL.md`).

### Solution

Make the place where the query string lives replaceable, with the address bar as the default. An
optional third argument of `createLocationStore` / `createUseQueryParams`:

```ts
type Location = {
  getSearch: () => string;
  setSearch: (search: string) => void;
  subscribe: (listener: () => void) => () => void;
};
```

- default implementation = today's code (`window.location.search`, `navigate`, `onLocationChange`);
- a hash router adapter reads and writes the part of `location.hash` after `?` and listens to `hashchange`;
- a memory adapter (a variable + a `Set` of listeners) makes the hook testable with `node --test`.

Nothing changes for existing callers. Do it only when one of the three cases is really needed.

---

## 8. `null` means "reset", so a param can't hold `null`

Limitation. From reading. `apply` treats `null` as "back to default".

### Issue

A param declared as `default: "all" as string | null` can never be set to `null`.

### Solution

Keep the behaviour (it is convenient and used by the demos) and document it in two places: the comment
of `ParamUpdates` and the "Behaviour you can rely on" list in `SKILL.md`: "`null` always means reset;
for an "empty" state use a value of your own (`""`, `"none"`)". No code change. Only if a real case for
nullable params appears: export a `RESET` constant and treat `null` as a normal value (breaking).

---

## 9. Repeated keys (`?a=1&a=2`) are not supported

Limitation. Verified.

### Issue

```
decode("t=1&t=2")  ->  { text: "1" }     only the first value is seen
```

Reading uses `get`, writing uses `set`. Foreign repeated keys are preserved (`x=1&x=2` stays), governed
ones collapse. A list has to go into one value (comma separated), which is what the demos do.

### Solution

Document it as a decision in `SKILL.md` next to the comma-list recommendation: "one key = one value;
a list is one comma separated value". No code change. If the native form is ever needed (for example
to read urls produced by an html form), add an optional pair to `ParamDef`,
`decodeAll(values: string[])` / `encodeAll(value): string[]`, used with `getAll` / `append` when present.

---

## 10. Names

Cleanup. Breaking (renames).

### Issue

After the React redesign most naming problems are gone (one hook, `searchParams`, `remove`). What is left:

- `getParam` reads like a function; it is the key in the url.
- `createQueryParams` and `createLocationStore` are default exports, `createUseQueryParams` is a named export.
- `urlKey` / `urlKeys` (functions of the core) and `getParam` (field of the config) name the same thing differently.

### Solution

- In `ParamDef` add `key?: string` as the preferred name and keep `getParam` as an accepted alias
  (`config[name].key ?? config[name].getParam ?? name`). Switch `SKILL.md` and the demos to `key`.
- Export all three factories as named exports and keep the two default exports for one version.

---

## 11. `toolsURLSearchParams.ts` is 119 lines for one used function

Cleanup.

### Issue

The library uses only `mergeURLSearchParams`, in one place (`separate`). The other five exports are
used by nothing in the library, yet every project which copies the skill gets them, and their `.js`.
`mergeURLSearchParams` itself has surprising rules (the position of the filter array among the
arguments does not matter; the first `URLSearchParams` ignores the filter) and returns a plain
`URLSearchParams`, not the readable one.

### Solution

Write what `separate` needs directly in `core/queryParams.ts`:

```ts
function separate(search, ctx) {
  const all = extractSearchParams(search);
  const result = new ReadableURLSearchParams();
  for (const key of urlKeys(ctx)) {
    all.getAll(key).forEach((value) => result.append(key, value));
  }
  result.sort(); // or config order, see suggestion 4
  return result;
}
```

Then move `toolsURLSearchParams.ts` (and its test) out of `queryparams/` into the repository, for
example `extras/`, and remove it from the files table of `SKILL.md`. The skill directory shrinks to two
core files and their `.js`.

---

## 12. Types for the `.js` files

Packaging.

### Issue

A plain html page or a JavaScript project gets `core/*.js` without types. Editors then offer no
completion for `store.` or `qp.`, and `// @ts-check` projects see `any`. A copied skill also can't tell
which version of the library it is.

### Solution

- In `scripts/transpile.ts`, after esbuild, emit declarations next to the `.js` files:
  `tsc --declaration --emitDeclarationOnly --allowImportingTsExtensions --rewriteRelativeImportExtensions`
  for `queryparams/core/*.ts`, producing `queryParams.d.ts`, `locationStore.d.ts`. Commit them like the
  `.js` files and include them in `pnpm transpile:check`.
- Add `export const VERSION = "1.0.0";` to `core/queryParams.ts`, kept equal to `metadata.version` of
  `SKILL.md` (one unit test compares the two).

---

## 13. Unit tests for the React hook

Tests.

### Issue

The core, the store (`tests/locationStore.test.ts`, with a fake `window`) and the types
(`tests/types.ts`) have unit tests. The React hook itself (`react/useQueryParams.ts`) is covered only
through the Playwright tests of the demos.

### Solution

`tests/useQueryParams.test.tsx` with `node --test`, the fake `window` from the store test and
`react-test-renderer` (or `@testing-library/react` with `jsdom`): a component rerenders when its key
changes and does not when a foreign key changes; two instances with different indexes don't rerender
each other; setters keep their identity between renders; server rendering (`renderToString`) gives the
defaults. They run in `pnpm test`, so they are part of `xx test` and CI without changes to the workflow.
