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
- read only values: everything which comes out of the library (`decode()`, `params`) is read only in
  the types, all the way down, so changing a shared decoded array in place does not compile; and
  `remove()` clears the decoded values of the removed keys (`tests/types.ts`, `tests/queryParams.test.ts`);
- three fixes in the core (`tests/queryParams.test.ts`): "is it the default" is decided by comparing
  encoded values instead of `JSON.stringify` (works for `Set`, `Date`, objects with another key order);
  a `decode` which throws gives the default of that param instead of crashing the page (optional
  `onError`); two params with the same key in the url, or an empty key, throw when the config is created;
- one state = one url: governed keys are always written in the order in which the params are defined
  in the config, foreign keys keep their places (`tests/queryParams.test.ts`, one Playwright test);
- readable url, last character: a `,` or `:` at the very end of the query string stays percent encoded,
  so it is not cut off when the url is pasted into a chat or an e-mail (`tests/queryParams.test.ts`);
- back button: a param can be defined with `history: "push"`, then a change of it adds an entry to the
  history of the browser instead of replacing the current one (`tests/locationStore.test.ts`, Playwright);
- the React redesign: one hook which subscribes to the url instead of two hooks, one of them with its
  own copy of the state. It removed both measured bugs of that copy (second `setParam` in one handler
  losing the first; a write erasing url changes made by anything else), gave `params` and decoded
  values a stable identity, and made the stores notice url changes made by a router
  (`tests/locationStore.test.ts`).

## Summary

| #   | Suggestion                                                            | Kind        | Breaking      |
| --- | --------------------------------------------------------------------- | ----------- | ------------- |
| 1   | The React hook works only with the query string of the address bar    | limitation  | no            |
| 2   | `null` means "reset", so a param can't hold `null`                    | limitation  | no            |
| 3   | Repeated keys (`?a=1&a=2`) are not supported                          | limitation  | no            |
| 4   | Names                                                                 | cleanup     | yes (renames) |
| 5   | `toolsURLSearchParams.ts` is not used by the library any more         | cleanup     | no            |
| 6   | Types for the `.js` files                                             | packaging   | no            |
| 7   | Unit tests for the React hook                                         | tests       | no            |
| 8   | Safari: typed characters are lost after 100 url changes in 10 seconds | bug         | no            |
| 9   | Reading the state does the full work on every render                  | performance | no            |
| 10  | One store per instance of a component, and per render for object ctx  | robustness  | no            |

Recommended next: **8**. It loses user input in one browser. After that 9 (cheaper reads) and 5
(a file nobody uses).

## What the second review found

After the React redesign every suggestion was checked again against the current code
(`core/queryParams.ts`, `core/locationStore.ts`, `react/useQueryParams.ts`). None had become obsolete.
What the redesign changed for the ones still open:

| #   | What the redesign changed for it                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------- |
| 1   | it is a decision of the new design, written down as a limitation                                            |
| 4   | fewer names are left; one new: the file `useQueryParams.ts` exports a factory called `createUseQueryParams` |

Suggestions 8, 9 and 10 come from that review. Number 8 is not caused by the redesign (the old
hooks wrote the url the same way); it was found by testing in a second browser engine.

---

## 1. The React hook works only with the query string of the address bar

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

## 2. `null` means "reset", so a param can't hold `null`

Limitation. From reading. `apply` treats `null` as "back to default".

### Issue

A param declared as `default: "all" as string | null` can never be set to `null`.

### Solution

Keep the behaviour (it is convenient and used by the demos) and document it in two places: the comment
of `ParamUpdates` and the "Behaviour you can rely on" list in `SKILL.md`: "`null` always means reset;
for an "empty" state use a value of your own (`""`, `"none"`)". No code change. Only if a real case for
nullable params appears: export a `RESET` constant and treat `null` as a normal value (breaking).

---

## 3. Repeated keys (`?a=1&a=2`) are not supported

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

## 4. Names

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

## 5. `toolsURLSearchParams.ts` is not used by the library any more

Cleanup.

### Issue

Since the keys are written in the order of the config, `core/queryParams.ts` builds its slices of the
url itself and no longer imports `core/toolsURLSearchParams.ts`. Nothing in the library uses any of
its six functions, yet every project which copies the skill gets the file (119 lines) and its `.js`.
`mergeURLSearchParams` also has surprising rules (the position of the filter array among the
arguments does not matter; the first `URLSearchParams` ignores the filter) and its results are plain
`URLSearchParams`, without the readable `toString()`.

### Solution

Move `toolsURLSearchParams.ts` and its test out of `queryparams/` into the repository, for example
`extras/`, and remove its row from the files table of `SKILL.md`. The skill directory shrinks to two
core files and their `.js`. If a project really uses these helpers, it can copy that one file.

---

## 6. Types for the `.js` files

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

## 7. Unit tests for the React hook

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

---

## 8. Safari: typed characters are lost after 100 url changes in 10 seconds

Bug. Verified in WebKit (the engine of Safari). `core/locationStore.ts`, `navigate`.

### Issue

Safari refuses `history.replaceState` after 100 calls within 10 seconds and throws. The library calls
it once for every change, so for every typed character. Measured by typing 260 characters fast into
the text input of the demos:

```
                      typed    input shows    url has    error
Chromium, both          260            260        260    none
WebKit, native JS       260            260        100    SecurityError: Attempt to use history.replaceState() more than 100 times per 10 seconds
WebKit, React           260            100        100    the same
```

- In the native JS page the field keeps the text (the browser owns it) but the url stops following.
- In React the field is controlled by the url, so **every character after the 100th is lost**.

Typing 8 characters per second for 15 seconds was fine (120 typed, 120 kept): the limit is 10 changes
per second sustained. It is reached by holding a key down (key repeat is about 30 per second, so after
3 seconds), by a fast typist in a burst, and by code which calls `setParam` in a loop or from a
`mousemove` / slider / scroll handler.

### Solution

Never let the write throw, and never let the state fall behind what the user did. In `locationStore.ts`:

- Keep the query string which **should** be in the url in a module variable, `pending: string | null`.
- `currentSearch()` returns `pending ?? window.location.search`. Everything already reads through it.
- `navigate()` tries `history.replaceState` inside `try / catch`. On success `pending = null`. On a
  refusal it keeps the value in `pending` and schedules a retry (`setTimeout`, about 300 ms, repeated
  until it succeeds). In both cases it notifies, so stores and components update immediately.
- When the url is changed by something else (back / forward, a router), drop `pending`.
- Export `getSearch()` (the same function) and use it in `useLocationSearch()` instead of reading
  `window.location.search`, so a link built from it carries the pending value too.

The url is then written through as today and only lags, by a fraction of a second, when the browser
refuses. Add a unit test with a fake `history` which throws after N calls, and run the Playwright
suite on WebKit too (one more project in `playwright.config.ts`; the browser is already installed by
`playwright install webkit`).

---

## 9. Reading the state does the full work on every render

Performance. From reading. `core/locationStore.ts`, `getParams`.

### Issue

React asks the store for the current state (`getParams`) on every render of a component which uses
the hook, and again after every url change, for every mounted component. Each call builds the list of
governed keys, copies them into a new `URLSearchParams` and serialises it, only to find out that nothing changed. With a list of 100
repeated components, one keystroke does that 100 times or more. Not noticeable in the demos; it grows
with the number of components.

### Solution

Remember the query string the last answer was computed from and return the previous answer when it
is the same string:

```ts
let seen: string | null = null;

function getParams(): C {
  const search = currentSearch();
  if (search === seen && snapshot) return snapshot.params; // one string comparison
  seen = search;
  ...today's code...
}
```

Do the same in the listener inside `subscribe`. The remaining work per url change is then small.

---

## 10. One store per instance of a component, and per render for object ctx

Robustness. From reading. `react/useQueryParams.ts`, `useMemo(() => createLocationStore(loose, ctx), [ctx])`.

### Issue

- Every component instance creates its own store, also when several components use the same hook with
  the same index. Each has its own listener on the url and its own `params` object, so two components
  showing the same state get two different (equal) objects.
- The store is recreated when `ctx` is a different value. For a string or a number that is right. For
  an object written inline (`useQueryParams({ id })`) it is a new object on every render: a new store
  and a new subscription on every render. `SKILL.md` says "string or number", the types allow anything.

### Solution

Keep the stores in the factory, one per set of url keys, and reuse them:

```ts
const stores = new Map<string, LocationStore<C>>();

function storeFor(ctx: unknown) {
  const id = loose.urlKeys(ctx).join("&"); // what the store governs - the same for equal ctx values
  let store = stores.get(id);
  if (!store) {
    store = createLocationStore(loose, ctx);
    stores.set(id, store);
  }
  return store;
}

const store = storeFor(ctx); // instead of useMemo
```

Equal indexes, also equal objects, then share one store, one listener and one `params` object. Stores
are cheap and listen only while something is subscribed, so keeping them in the map costs little;
`remove()` can delete the entry.
