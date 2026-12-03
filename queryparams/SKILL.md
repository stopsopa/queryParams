---
name: queryparams
description: Keep application state (form values, filters, tabs, pagination, state of repeated components) in the url query string as typed values with defaults, using the files in this directory - plain TypeScript / JavaScript (native ES modules, no bundler needed) or React hooks. Use when the user asks to store / sync / persist state in the url, query string, search params or "GET params", wants shareable or reload-proof urls, or when the project already contains queryParams.ts, locationStore.ts, modURLSearchParams.ts or createUseQueryParams.ts.
license: GPL-2.0-only
metadata:
  author: stopsopa
  version: "1.0.0"
  website: https://github.com/stopsopa/queryParams
  created: "2026-12-03 14:34:55"
---

# queryparams: typed state in the url query string

You describe once what is stored in the url (name, default value, how to encode, how to decode)
and get typed values plus functions to change them. The url is the state: reload, share, back
button all work.

- Live demos (both flavours): `https://stopsopa.github.io/queryParams/`
- Source of truth: the files in this directory. Every function has a comment with an example at
  its definition. If this file and the code disagree, the code wins and this file should be corrected.

## 1. Files and what to copy

Everything in this directory is the library. Copy it into the project (copy, do not link to a remote
url) and keep the `core/` + `react/` layout, the files import each other with relative paths.

| File                            | What it is                                                            | Needs |
| ------------------------------- | --------------------------------------------------------------------- | ----- |
| `core/queryParams.ts`           | pure logic: config -> `decode`, `diff`, `apply`, `separate`, `remove` | -     |
| `core/locationStore.ts`         | browser binding without a framework: read / write / subscribe         | -     |
| `core/toolsURLSearchParams.ts`  | helpers for `URLSearchParams` (merge, sync, compare, sort)            | -     |
| `core/*.js`                     | the same three files transpiled, GENERATED - never edit them          | -     |
| `react/modURLSearchParams.ts`   | React hook, the url is the state, writes through injected `navigate`  | react |
| `react/createUseQueryParams.ts` | React hook with local copy of the state and `diff`                    | react |

Which files for which project:

| Project                                | Copy                       | Import from                         |
| -------------------------------------- | -------------------------- | ----------------------------------- |
| plain html page, no build step         | `core/*.js`                | `./queryparams/core/queryParams.js` |
| TypeScript without React (any bundler) | `core/*.ts`                | `./queryparams/core/queryParams.ts` |
| React                                  | `core/*.ts` + `react/*.ts` | `./queryparams/react/...ts`         |

The `.ts` files import each other with the `.ts` extension. TypeScript needs
`"allowImportingTsExtensions": true` (default in Vite templates).

## 2. The config (same for every flavour)

```ts
{
  text: {
    default: "",                      // used when the key is not in the url; defines the type of the param
    getParam: "t",                    // key in the url - as short as possible (falls back to the name "text")
    encode: (value) => value,         // value -> string for the url
    decode: (value) => value,         // string from the url -> value
  },
  page: {
    default: 1,
    getParam: "p",
    encode: (value) => String(value),
    decode: (value) => Number(value),
  },
  tags: {
    default: [] as string[],          // cast the default when the type cannot be inferred from the literal
    getParam: "g",
    // list as comma separated values: ?g=red,green  (when a value can't contain a comma)
    encode: (value) => value.join(","),
    decode: (value) => value.split(",").filter(Boolean),
    // JSON.stringify() works as well, for any content, but the url gets ugly: ?g=%5B%22red%22,%22green%22%5D
    // encode: (value) => JSON.stringify(value),
    // decode: (value) => {
    //   try {
    //     return JSON.parse(value);
    //   } catch {
    //     return [];                  // the url is user input - decode must never throw
    //   }
    // },
  },
  open: {
    default: false,
    getParam: "o",
    encode: (value) => (value ? "1" : "0"),
    decode: (value) => value === "1",
  },
}
```

Recommendations for the config:

- **Use the shortest possible keys in the url** (`getParam: "t"`, not `"text"` or `"searchText"`):
  one or two characters. Urls have limited length, repeated components multiply every key
  (`t-1`, `t-2`...), and a short url is easier to read and share. The long, descriptive name stays
  in the code (`params.text`, `setParam("text", ...)`), only the url gets the short one.
  Keys have to be unique among all configs used on one page.
- **Keep the encoded values short and readable too**: `"1"` / `"0"` for booleans, comma separated
  list for arrays of simple values. `JSON.stringify` only when the structure really needs it
  (nested objects, values which may contain a comma): it works, but the url is ugly.
- **Validate in `decode`**: accept only known options, fall back to the default. The url is user input.

### A lot of data in one field: compress it with lz-string

When a single field has no good short representation and there is a lot of it (a big object, a long
list of objects, a longer text), compress that one field with
[lz-string](https://www.npmjs.com/package/lz-string). Only that field: keep simple fields readable
as above. The value is not human readable any more, but the url is much shorter.

```ts
import LZString from "lz-string";

type Filters = { tags: string[]; ranges: { from: number; to: number }[]; note: string };

const emptyFilters: Filters = { tags: [], ranges: [], note: "" };

const config = {
  filters: {
    default: emptyFilters,
    getParam: "f",
    // JSON -> compressed string made of characters safe for the url
    encode: (value: Filters) => LZString.compressToEncodedURIComponent(JSON.stringify(value)),
    decode: (value: string): Filters => {
      try {
        // gives null / "" for a damaged value, JSON.parse throws then
        return JSON.parse(LZString.decompressFromEncodedURIComponent(value));
      } catch {
        return emptyFilters;
      }
    },
  },
};
```

Getting the library:

- project with a bundler: install it locally, `pnpm add lz-string` (or `npm install lz-string`),
  and `import LZString from "lz-string"` as above;
- plain html page without a build step: load it from a cdn, as a module or as a global:

  ```html
  <script type="module">
    import LZString from "https://esm.sh/lz-string@1.5.0";
  </script>

  <!-- or: window.LZString -->
  <script src="https://cdn.jsdelivr.net/npm/lz-string@1.5.0/libs/lz-string.min.js"></script>
  ```

Use exactly this pair of functions (`compressToEncodedURIComponent` /
`decompressFromEncodedURIComponent`), the other ones of lz-string produce characters which are not
safe in a url. Don't compress short values: the result can be longer than the original.

Behaviour you can rely on:

- **Default is not written to the url.** Setting a value equal to its `default` (compared with
  `JSON.stringify`) removes the key. Reading a missing key gives the `default`. Urls stay short.
- **Foreign keys are never touched.** Only the keys from the config are read, written or removed.
- **Readable urls.** `:` `,` `/` are written as they are (`?p=https://a/b,c:d`), not as `%3A` `%2C` `%2F`.
  Automatic, nothing to call or remember.
- **Types come from `default`.** `params.page` is `number`, `setParam("page", "2")` is a type error.
  Arguments of `encode` / `decode` need no annotations. The same config object works in every flavour.
  Needs TypeScript 5.4 or newer.
- Writes use "replace" (no new history entry per keystroke).

## 3. Native JS / TypeScript without a framework

```html
<input type="text" id="text" />
<input type="checkbox" id="open" />

<script type="module">
  import createQueryParams from "./queryparams/core/queryParams.js";
  import createLocationStore from "./queryparams/core/locationStore.js";

  const qp = createQueryParams({
    text: { default: "", getParam: "t", encode: (v) => v, decode: (v) => v },
    open: { default: false, getParam: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
  });

  // reads window.location.search, writes with history.replaceState
  const store = createLocationStore(qp);

  const text = document.querySelector("#text");
  const open = document.querySelector("#open");

  // url -> controls
  function render() {
    const params = store.getParams(); // { text: string, open: boolean }, defaults filled in
    if (text.value !== params.text) text.value = params.text; // do not move the caret while typing
    open.checked = params.open;
  }
  store.subscribe(render); // called when the governed part of the url changes (also back / forward)
  render();

  // controls -> url
  text.addEventListener("input", () => store.setParam("text", text.value)); // ?t=abc
  open.addEventListener("change", () => store.setParam("open", open.checked)); // ?t=abc&o=1

  // many params, one url change, one render
  // store.setParams({ text: "abc", open: true });
  // null = back to default (key removed)
  // store.setParams({ text: null, open: null });
</script>
```

Store API: `getParams()`, `getDiff()` (only non default values), `getSearchParams()` (only governed
keys), `setParam(name, value)`, `setParams(updates)`, `subscribe(listener)` (returns unsubscribe),
`destroy()`.

Two more functions from `locationStore`, for things a single store can't do:

```js
import { navigate, onLocationChange } from "./queryparams/core/locationStore.js";

// write any query string / URLSearchParams to the url, all stores get notified
navigate(qp.remove(window.location.search)); // e.g. the url without the keys of this config

// called after every change of the url (also browser back / forward)
onLocationChange(() => console.log(window.location.search));
```

## 4. React: the url is the state (`modURLSearchParams`)

Default choice for React. No local copy of the values. The router is injected, examples use
`react-router-dom`, any function `(to: { search: string }, options?: { replace?: boolean }) => void` works.

```tsx
import { useLocation, useNavigate } from "react-router-dom";

import modURLSearchParams from "./queryparams/react/modURLSearchParams.ts";

// OUTSIDE of the component - the factory creates the hook once
const { useQueryParams } = modURLSearchParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  open: { default: false, getParam: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

export default function Filters() {
  const location = useLocation();
  const navigate = useNavigate();

  const { params, setParam, setParams } = useQueryParams(location.search, navigate);

  return (
    <form>
      <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />
      <input type="checkbox" checked={params.open} onChange={(e) => setParam("open", e.target.checked)} />
      {/* many params in one navigation = one render */}
      <button type="button" onClick={() => setParams({ text: "", open: false })}>
        reset
      </button>
    </form>
  );
}
```

Hook returns `params`, `setParam`, `setParams` and
`updatedURLSearchParams` (only the keys governed by the hook).

**Required with react-router 7 when controls are bound to the url:**

```tsx
<BrowserRouter useTransitions={false}>
```

By default react-router updates the location inside `React.startTransition()`, the controlled input
gets its new value with a delay: React reverts the control for a moment and the caret in a text
input jumps to the end.

### Many instances of one component on a page

Pass a key function as the second argument of the factory and an index (or id) as the third argument of the hook.
Once the key function is there, TypeScript requires the index everywhere (forgetting it is a compile error).

```tsx
const { useQueryParams, separateIndexedSearchParams, removeIndexedSearchParams } = modURLSearchParams(
  {
    text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
    open: { default: false, getParam: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
  },
  (key, i: number) => `${key}-${i}`, // url keys: t-1, o-1, t-2, o-2 ...
);

function Parent() {
  const location = useLocation();
  const navigate = useNavigate();

  // url without the keys of instance i
  const remove = useCallback(
    (i: number) => {
      const next = removeIndexedSearchParams(window.location.search, i);
      navigate({ search: next.toString() }, { replace: true });
    },
    [navigate],
  );

  return [1, 2, 3].map((i) => {
    // only the keys of instance i, as a string
    const search = separateIndexedSearchParams(location.search, i).toString();
    return <Child key={i} i={i} search={search} navigate={navigate} onRemove={remove} />;
  });
}

type ChildProps = { i: number; search: string; navigate: NavigateFunction; onRemove: (i: number) => void };

const Child = React.memo(function Child({ i, search, navigate, onRemove }: ChildProps) {
  const { params, setParam } = useQueryParams(search, navigate, i);

  return (
    <div>
      <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />
      <button type="button" onClick={() => onRemove(i)}>
        remove
      </button>
    </div>
  );
});
```

Why it is written this way: the parent rerenders on every url change, so the children are wrapped in
`React.memo` and get only props which stay the same until their own params change. Then typing in
one instance does not rerender the others.

- `search` is a string with only the keys of that instance, not the whole `location.search`.
- `onRemove={remove}` + `i={i}`, not `onRemove={() => remove(i)}`: an inline function is a new prop on every render.
- `remove` reads `window.location.search` (always current), so it does not depend on `location.search`
  and stays the same function.
- A value equal to its default has no key in the url. If you derive the list of instances from the
  keys present in the url, an instance with everything at default disappears: keep the list in its own param.

## 5. React: hook with local state (`createUseQueryParams`)

Second React flavour. Used the same way, differences: it also returns `diff` (only the values
different than default), the first argument can be any url-like string, and there is no key
function (not for repeated components). The config is the same.

```tsx
import { useLocation, useNavigate } from "react-router-dom";

import { createUseQueryParams } from "./queryparams/react/createUseQueryParams.ts";

const useQueryParams = createUseQueryParams({
  text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
  open: { default: false, getParam: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

export default function Filters() {
  const location = useLocation();
  const navigate = useNavigate();

  const { params, diff, setParam, setParams } = useQueryParams(location.search, navigate);

  return (
    <form>
      <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />
      <input type="checkbox" checked={params.open} onChange={(e) => setParam("open", e.target.checked)} />
      {/* null = back to default */}
      <button type="button" onClick={() => setParams({ text: null, open: null })}>
        reset
      </button>
      <pre>{JSON.stringify(diff)}</pre>
    </form>
  );
}
```

`navigate` is optional. Without it the hook does not touch the url: `setParam` / `setParams` update
the local state and return the next `URLSearchParams`, and you decide when to write it (an "Apply"
button, own router): ``myRouter.replace(`?${setParam("text", "abc")}`)``.

## 6. Core without a browser (server, tests, building links)

`createQueryParams()` returns pure functions, nothing touches `window`. The first argument of each
is a full url, a path with query, `"?a=b"`, `"a=b"` or `URLSearchParams`.

```ts
import createQueryParams from "./queryparams/core/queryParams.ts";

const qp = createQueryParams(
  {
    text: { default: "", getParam: "t", encode: (v) => v, decode: (v) => v },
    open: { default: false, getParam: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
  },
  (key, i: number) => `${key}-${i}`, // optional. With it the index is the required last argument below
);

// read
qp.decode("?t-1=abc&x=1", 1); //                 { text: "abc", open: false }
qp.diff("?t-1=abc&x=1", 1); //                   { text: "abc" }

// change - each returns a new URLSearchParams, the input is not modified
qp.apply("?t-1=abc&x=1", { open: true }, 1); //  t-1=abc&x=1&o-1=1
qp.apply("?t-1=abc&x=1", { text: "" }, 1); //    x=1                 (default -> key removed)
qp.apply("?t-1=abc&x=1", { text: null }, 1); //  x=1                 (null -> key removed)
qp.separate("?t-1=abc&x=1", 1); //               t-1=abc             (only the keys of this config)
qp.remove("?t-1=abc&x=1", 1); //                 x=1                 (everything except them)

// link to a page in given state
const href = `/list?${qp.apply("", { text: "abc", open: true }, 1)}`; // /list?t-1=abc&o-1=1
```

`core/toolsURLSearchParams.ts` has general helpers for `URLSearchParams` (merge, sync, compare,
sort), see the comments in the file.

## 7. Do not

- Do not edit `core/*.js`. They are generated from the `.ts` files next to them.
- Do not call the factories (`modURLSearchParams`, `createUseQueryParams`, `createQueryParams`)
  inside a React component. Call them once at module level.
- Do not write `URLSearchParams` handling for the governed keys by hand next to the library
  (`new URLSearchParams(...)`, `get("t")`, `set("t", ...)`): use `params`, `setParam` / `setParams`,
  `qp.apply` / `qp.remove`.
- Do not call `setParam` several times in a row for one user action. Use `setParams({...})`:
  one url change, one render.
- Do not let `decode` throw and do not trust its input: the url is user input. Validate and fall back.
- Do not use long descriptive keys in the url (`getParam: "selectedCategories"`). One or two characters.
- Do not store secrets or large data in the url.
- Do not use two configs with the same url keys on one page. Use different `getParam` values or a key function.
