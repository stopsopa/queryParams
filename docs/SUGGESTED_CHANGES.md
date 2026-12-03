# Suggested changes to the library

Review of the library files only (`queryparams/core/*.ts`, `queryparams/react/*.ts`), not of the demos
or the tooling. Nothing below is implemented: it is a list to pick from.

How to read it:

- Every suggestion has an **Issue** section (what is wrong, with an example) and a **Solution**
  section (exactly what to change and where).
- **Verified** = reproduced by running the code, the output is quoted. **From reading** = concluded
  from the source, not run.
- "Breaking" says whether existing configs / callers would have to change.

Already done and removed from this list: the type-only items (one shared `ParamDef` for every
flavour with no annotations needed, and the index being required by TypeScript once a key function
is used). They are covered by `tests/types.ts`.

## Summary

| #   | Suggestion                                                               | Kind        | Breaking          |
| --- | ------------------------------------------------------------------------ | ----------- | ----------------- |
| 1   | `createUseQueryParams`: second `setParam` in one handler loses the first | bug         | no                |
| 2   | `createUseQueryParams`: writes a stale copy of the url                   | bug         | no                |
| 3   | Default check: compare encoded values, not `JSON.stringify`              | bug         | edge cases only   |
| 4   | A `decode` which throws crashes the page                                 | robustness  | no                |
| 5   | Duplicate url keys in one config are not detected                        | robustness  | no                |
| 6   | Same state can give two different urls (order of keys)                   | behaviour   | url order changes |
| 7   | Readable url: trailing `,` `:` can be cut off when the url is pasted     | risk        | no                |
| 8   | No way to add a history entry (always "replace")                         | feature     | no                |
| 9   | `params` are new objects / arrays on every unrelated url change          | performance | no                |
| 10  | `modURLSearchParams` is tied to `window.location`                        | design      | no                |
| 11  | Url changed by someone else is not noticed by stores                     | limitation  | no                |
| 12  | `null` means "reset", so a param can't hold `null`                       | limitation  | no                |
| 13  | Repeated keys (`?a=1&a=2`) are not supported                             | limitation  | no                |
| 14  | Names which say different things in different files                      | cleanup     | yes (renames)     |
| 15  | `toolsURLSearchParams.ts` is 119 lines for one used function             | cleanup     | no                |
| 16  | Types for the `.js` files                                                | packaging   | no                |
| 17  | Unit tests for the hooks and the store                                   | tests       | no                |

Recommended first batch: 1, 2, 3, 4, 5. They are small, not breaking and remove real traps.
Then decide 6 and 14 together, because both change what users see.

---

## 1. `createUseQueryParams`: second `setParam` in one handler loses the first

Bug. Verified in the browser. `react/createUseQueryParams.ts`, `setParams`.

### Issue

In short: when one click calls `setParam` twice, only the second call survives.

**Step 1. The component.** Two params, one button which sets both:

```tsx
const useQueryParams = createUseQueryParams({
  text: { default: "", getParam: "t", encode: (v) => v, decode: (v) => v },
  open: { default: false, getParam: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
});

function Form() {
  const { params, setParam } = useQueryParams(location.search, navigate);

  return (
    <button
      onClick={() => {
        setParam("text", "abc");
        setParam("open", true);
      }}
    >
      set both
    </button>
  );
}
```

**Step 2. What you expect** after the click: `params` is `{ text: "abc", open: true }`, url is `?t=abc&o=1`.

**Step 3. What happens** (measured, the same button with each hook):

```
createUseQueryParams   params: { text: "",    open: true }   url: ?o=1          <- "abc" is lost
modURLSearchParams     params: { text: "abc", open: true }   url: ?t=abc&o=1    <- correct
```

**Step 4. Why.** When `Form` renders, the hook reads its state once into a local variable (inside the
hook it is called `updatedURLSearchParams`). At the moment of the click it holds the url as it was at
the last render: empty. `setParam` computes "that variable + my change":

```
variable at the time of the click:   (empty)

setParam("text", "abc")   next = (empty) + t=abc   ->  "t=abc"    saved as new state, written to the url
                          ...but the variable is still (empty): React has not rendered again yet,
                          a variable of an already running function can't change

setParam("open", true)    next = (empty) + o=1     ->  "o=1"      saved as new state, written to the url
                          it never saw "t=abc", and it overwrites it
```

Both calls start from the same old snapshot, so the last one wins. Calling `setParam` once per click
works, which is why no demo shows it (the demos use `setParams({ ... })` for several values).

`modURLSearchParams` and `locationStore` are not affected: they don't keep a snapshot, every call reads
the url as it is at that moment, so the second call starts from `t=abc`.

A side note in the same place: `setParam` / `setParams` are new functions on every render here (in
`modURLSearchParams` they are stable), so a child receiving them can't benefit from `React.memo`.

### Solution

Keep the latest params in a ref which is updated synchronously, and build `next` from the ref:

```ts
const latest = useRef(updatedURLSearchParams);
latest.current = updatedURLSearchParams; // every render

const setParams = useCallback(
  (updates) => {
    const next = qp.apply(latest.current, normalize(updates));
    latest.current = next; // the second call in the same handler starts from here
    setState({ inputKey: inputKeyRef.current, searchParams: next });
    ...
    return next;
  },
  [navigate],
);
```

`useCallback` with `[navigate]` makes both setters stable as a side effect. Add a test which calls
`setParam` twice in one handler and expects both keys in the result. If suggestion 14 (one React hook)
is taken, this file is rebuilt and the bug disappears with it.

---

## 2. `createUseQueryParams`: writes a stale copy of the url

Bug. Verified in the browser. Same function, the part which calls `navigate`.

### Issue

In short: this hook does not add its change to the url which is in the address bar. It replaces the
address bar with its own remembered copy of the url plus the change. If the address bar changed since
the copy was made, that change is erased.

**Step 1. The hook gets the url from you**, as an argument, when the component renders:

```tsx
const { setParam } = useQueryParams(location.search, navigate);
```

It keeps that string as its copy. The copy is refreshed only when the component renders again with a
different `location.search`.

**Step 2. Something changes the address bar without React rendering again.** Anything which is not
the router does that: another library, an analytics script, the native JS flavour of this library
(`locationStore`), or your own code:

```ts
window.history.replaceState(null, "", "?tab=2");
```

Now the address bar says `?tab=2`, but the hook's copy is still empty, because nothing told React to render.

**Step 3. The user types into the field**, the component calls `setParam("text", "abc")`.

**Step 4. What you expect:** `?tab=2&t=abc`. The hook should only touch its own key.

**Step 5. What happens** (measured, the same steps with each hook):

```
                        address bar before     after setParam("text", "abc")
createUseQueryParams    ?tab=2                 ?t=abc           <- tab=2 is erased
modURLSearchParams      ?tab=2                 ?tab=2&t=abc     <- correct
```

**Step 6. Why.** The hook computes `copy + change` = `(empty) + t=abc` and writes the whole result with
`navigate`. `tab=2` was never in the copy, so it is not in the result. `modURLSearchParams` computes
`window.location.search + change` at the moment of the call, so it always starts from what is really
in the address bar.

The same mechanism also bites without any outside code: two components using this hook, both calling
`setParam` in the same event, each write "my copy + my change" and the second erases the first
(that is suggestion 1 seen from another side).

This breaks the rule the library promises everywhere else: "foreign keys are never touched".

### Solution

When `navigate` is given, apply the update to the live url, exactly as `modURLSearchParams` does:

```ts
if (navigate) {
  const current = extractSearchParams(window.location.search);
  const live = qp.apply(current, normalized);
  if (live.toString() !== current.toString()) {
    navigate({ search: live.toString() }, { replace: true });
  }
}
```

The local state keeps being updated from `urlInput` as today. Without `navigate` nothing changes (the
caller writes the returned value and owns the consequences).

---

## 3. Default check: compare encoded values, not `JSON.stringify`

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

## 4. A `decode` which throws crashes the page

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

## 5. Duplicate url keys in one config are not detected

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

## 6. Same state can give two different urls (order of keys)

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

## 7. Readable url: trailing `,` `:` can be cut off when the url is pasted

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

## 8. No way to add a history entry (always "replace")

Feature. From reading. `locationStore.ts` `navigate` always calls `history.replaceState`; both hooks
always pass `{ replace: true }`.

### Issue

Right for typing into a text field, wrong for things the user expects the back button to undo: page
number, selected tab, opened item.

### Solution

Per param in the config, so call sites don't change:

```ts
page: { default: 1, getParam: "p", history: "push", encode: ..., decode: ... },
```

- `ParamDef` gets optional `history?: "replace" | "push"` (default `"replace"`).
- `apply` stays pure. The writers decide: when any param changed by a call has `history: "push"`, the
  hooks call `navigate(..., { replace: false })` and `locationStore.navigate` gets a second argument
  `{ history }` and uses `history.pushState`.
- `locationStore` already listens to `popstate`, so going back updates the stores without more work.

---

## 9. `params` are new objects / arrays on every unrelated url change

Performance. From reading. `decode` builds everything from scratch on every call, and
`locationStore.getParams()` has no cache.

### Issue

In `modURLSearchParams` the result is memoised on the hook's slice, so a child given only its slice is
fine. But a component given the whole `location.search` gets a new `params` object, and new arrays
inside it, whenever any foreign key changes. `useEffect(..., [params.tags])` then runs for nothing.

### Solution

Cache per param inside `createQueryParams`: remember the last raw string and the value decoded from it,
and return that same value while the raw string is unchanged.

```ts
const cache = new Map<string, { raw: string; value: unknown }>(); // key: final url key (includes ctx)

function decodeOne(name, key, raw) {
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value;
  const value = config[name].decode(raw);
  cache.set(key, { raw, value });
  return value;
}
```

Values keep their identity everywhere (both hooks and the store) for free. The `params` object itself
can be kept stable the same way (return the previous object when every value is identical). The cache
holds one entry per governed key, so it does not grow with use; `remove`d instances leave small stale
entries, acceptable or cleared in `remove`.

---

## 10. `modURLSearchParams` is tied to `window.location`

Design. From reading. `react/modURLSearchParams.ts`, `setParams`.

### Issue

Writing starts from `window.location.search`, whatever was passed as `search`. That is deliberate (it
keeps the callback stable), but it means the hook can't work with a hash router, a memory router,
tests without a browser url, or a `search` that is not the page's own query string. Two smaller things
in the same function:

- without `navigate`, `setParam` does nothing, silently;
- the memo depends on `[search, ctx]`: passing a `URLSearchParams` object or an object as `ctx`
  creates new ones on every render, so nothing is memoised and `setParam` is never stable.

### Solution

- Add an optional options object as the third argument of the factory:
  `modURLSearchParams(config, keyFn, { getSearch: () => string })`, default
  `() => window.location.search`. `setParams` calls `getSearch()` instead of reading `window` directly.
  A memory router passes `() => router.state.location.search`.
- In `setParams`, replace `if (!navigate) return;` with a one-time `console.warn` saying that
  `navigate` was not passed.
- Key the first memo on `typeof search === "string" ? search : search.toString()`, and document in
  `SKILL.md` that `ctx` has to be a string or a number.

---

## 11. Url changed by someone else is not noticed by stores

Limitation. From reading. `locationStore.ts`, `onLocationChange`.

### Issue

It listens to the library's own event and to `popstate`. A router or any other code calling
`history.pushState` / `replaceState` changes the url without either, so stores keep showing old values
until the next own change.

### Solution

- In `onLocationChange`, also subscribe to the Navigation API where it exists:
  `window.navigation?.addEventListener("currententrychange", listener)` (and remove it in the returned
  function). It fires for every change of the url, whoever made it.
- Export `notify()` (it dispatches the library's event) for browsers without that API, so other code
  can tell the stores after its own `pushState`.
- Document both in the comment at the top of the file and in `SKILL.md`.

---

## 12. `null` means "reset", so a param can't hold `null`

Limitation. From reading. `apply` treats `null` as "back to default".

### Issue

A param declared as `default: "all" as string | null` can never be set to `null`.

### Solution

Keep the behaviour (it is convenient and used by the demos) and document it in two places: the comment
of `ParamUpdates` and the "Behaviour you can rely on" list in `SKILL.md`: "`null` always means reset;
for an "empty" state use a value of your own (`""`, `"none"`)". No code change. Only if a real case for
nullable params appears: export a `RESET` constant and treat `null` as a normal value (breaking).

---

## 13. Repeated keys (`?a=1&a=2`) are not supported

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

## 14. Names which say different things in different files

Cleanup. Breaking (renames).

### Issue

- `updatedURLSearchParams` is "only the keys of this hook" in `modURLSearchParams` and "the whole url
  including foreign keys" in `createUseQueryParams`.
- `getParam` reads like a function; it is the key in the url.
- `modURLSearchParams` does not say what it is (a hook factory). `separateIndexedSearchParams` /
  `removeIndexedSearchParams` are `qp.separate` / `qp.remove` under longer names.
- `createUseQueryParams` is a named export, the other three factories are default exports.
- `setParam` returns `URLSearchParams` in one hook and nothing in the other.
- There are two React hooks with overlapping purpose (this is also the open decision in `PLAN.md`).

### Solution

One React file, `react/useQueryParams.ts`, built on the logic of `modURLSearchParams` (the url is the
state), which also removes suggestions 1 and 2:

```ts
const { useQueryParams, separate, remove } = createUseQueryParams(config, keyFn?);

const { params, diff, searchParams, setParam, setParams } = useQueryParams(search, navigate, ctx?);
```

- `diff` comes from the core (`qp.diff`), so nothing of `createUseQueryParams` is lost; "any url-like
  input" is already handled by the core for both.
- `searchParams` replaces `updatedURLSearchParams` and always means "only the keys of this hook".
- `separate` / `remove` replace the two `...IndexedSearchParams` names.
- In `ParamDef`, add `key` as the preferred name and keep `getParam` as an accepted alias.
- All factories as named exports.
- Keep `modURLSearchParams.ts` and `createUseQueryParams.ts` for one version as thin files which
  re-export the new hook under the old names, then delete them. Update `SKILL.md` and the demos in the same change.

---

## 15. `toolsURLSearchParams.ts` is 119 lines for one used function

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
  result.sort(); // or config order, see suggestion 6
  return result;
}
```

Then move `toolsURLSearchParams.ts` (and its test) out of `queryparams/` into the repository, for
example `extras/`, and remove it from the files table of `SKILL.md`. The skill directory shrinks to two
core files and their `.js`.

---

## 16. Types for the `.js` files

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

## 17. Unit tests for the hooks and the store

Tests.

### Issue

`core/queryParams.ts` and `toolsURLSearchParams.ts` have unit tests, and the types have
`tests/types.ts`. `locationStore.ts` and both hooks are covered only through the Playwright tests of
the demos, which is how suggestions 1 and 2 went unnoticed: no demo calls `setParam` twice in a handler.

### Solution

- `tests/locationStore.test.ts` with `node --test` and a small fake `window` (`location.search`,
  `location.pathname`, `location.hash`, `history.replaceState`, `addEventListener`,
  `dispatchEvent`): write, read back, `subscribe` fires only for own keys, two stores don't disturb
  each other, `destroy` stops notifications.
- `tests/hooks.test.tsx` with `react-dom/server`'s `renderToString` for reading, and
  `react-test-renderer` (or `@testing-library/react` with `jsdom`) for the setters. First tests: one per
  bug above (two `setParam` calls in one handler; a foreign change between render and `setParam`).
- Both run in `pnpm test`, so they are part of `xx test` and CI without changes to the workflow.
