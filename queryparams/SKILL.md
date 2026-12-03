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

| File                           | What it is                                                             | Needs  |
| ------------------------------ | ---------------------------------------------------------------------- | ------ |
| `core/queryParams.ts`          | pure logic: config -> `decode`, `diff`, `apply`, `separate`            | -      |
| `core/locationStore.ts`        | browser binding without a framework: read / write / subscribe          | -      |
| `core/toolsURLSearchParams.ts` | helpers for `URLSearchParams` (merge, sync, compare, sort)             | -      |
| `core/*.js`                    | the same three files transpiled, GENERATED - never edit them           | -      |
| `react/modURLSearchParams.ts`  | React hook, the url is the state, writes through injected `navigate`   | react  |
| `react/createUseQueryParams.ts`| React hook, returns next `URLSearchParams`, caller writes it           | react  |

Which files for which project:

| Project                                   | Copy                       | Import from                         |
| ----------------------------------------- | -------------------------- | ----------------------------------- |
| plain html page, no build step            | `core/*.js`                | `./queryparams/core/queryParams.js` |
| TypeScript without React (any bundler)    | `core/*.ts`                | `./queryparams/core/queryParams.ts` |
| React                                     | `core/*.ts` + `react/*.ts` | `./queryparams/react/...ts`         |

The `.ts` files import each other with the `.ts` extension. TypeScript needs
`"allowImportingTsExtensions": true` (default in Vite templates).

## 2. The config (same for every flavour)

```ts
{
  text: {
    default: "",                      // used when the key is not in the url; defines the type of the param
    getParam: "t",                    // key in the url. Optional in core (falls back to the name "text")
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
    getParam: "tags",
    encode: (value) => JSON.stringify(value),
    decode: (value) => {
      try {
        return JSON.parse(value);
      } catch {
        return [];                    // the url is user input - decode must never throw
      }
    },
  },
  open: {
    default: false,
    getParam: "o",
    encode: (value) => (value ? "1" : "0"),
    decode: (value) => value === "1",
  },
}
```

Behaviour you can rely on:

- **Default is not written to the url.** Setting a value equal to its `default` (compared with
  `JSON.stringify`) removes the key. Reading a missing key gives the `default`. Urls stay short.
- **Foreign keys are never touched.** Only the keys from the config are read, written or removed.
- **Types come from `default`.** `params.page` is `number`, `setParam("page", "2")` is a type error.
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

Changing the url outside of a store (e.g. removing keys of a deleted component): use `navigate()`
from `locationStore` so every store is notified. `onLocationChange(listener)` listens to all url changes.

```js
import { navigate, onLocationChange } from "./queryparams/core/locationStore.js";

const next = new URLSearchParams(window.location.search);
next.delete("something");
navigate(next);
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

`getParam` is required in this flavour. Hook returns `params`, `setParam`, `setParams` and
`updatedURLSearchParams` (only the keys governed by the hook).

**Required with react-router 7 when controls are bound to the url:**

```tsx
<BrowserRouter useTransitions={false}>
```

By default react-router updates the location inside `React.startTransition()`, the controlled input
gets its new value with a delay: React reverts the control for a moment and the caret in a text
input jumps to the end.

### Many instances of one component on a page

Pass a key function as the second argument and a context (index, id) as the third argument of the hook.

```tsx
const { useQueryParams, separateIndexedSearchParams } = modURLSearchParams(
  {
    text: { default: "", getParam: "t", encode: (value) => value, decode: (value) => value },
    open: { default: false, getParam: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
  },
  (key, i?: number) => `${key}-${i}`, // url keys: t-1, o-1, t-2, o-2 ...
);

function Parent() {
  const location = useLocation();
  const navigate = useNavigate();

  return [1, 2, 3].map((i) => {
    // only the keys of this child, as a string: the prop changes only when params of this child change
    const search = separateIndexedSearchParams(location.search, i).toString();
    return <Child key={i} i={i} search={search} navigate={navigate} />;
  });
}

// React.memo + string prop = editing one child does not rerender the other children
const Child = React.memo(function Child({ i, search, navigate }: { i: number; search: string; navigate: NavigateFunction }) {
  const { params, setParam } = useQueryParams(search, navigate, i);

  return <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />;
});
```

- Give children only stable props (strings, numbers, `navigate`, `useCallback` functions).
  `onDelete={() => remove(i)}` creates a new function on every url change and defeats `React.memo`;
  pass `onDelete={remove}` and `i={i}` instead.
- In callbacks of the parent read `window.location.search` (live) instead of `location.search`,
  so the callback does not need `location.search` in its dependencies.
- Removing an instance: delete its keys and navigate.

```tsx
const remove = useCallback(
  (i: number) => {
    const next = new URLSearchParams(window.location.search);
    separateIndexedSearchParams(next, i).forEach((_, key) => next.delete(key));
    navigate({ search: next.toString() }, { replace: true });
  },
  [navigate],
);
```

- If the list of instances is derived from the keys present in the url, remember that a value equal
  to default removes its key: an instance with all values at default has no keys. Keep the list of
  instances somewhere else (own param) or accept that such instance disappears.

## 5. React: hook that does not write to the url (`createUseQueryParams`)

Use it when the caller has to decide when and how the url is written (own router api, a "Apply"
button, merging with other changes). `setParam` / `setParams` return the next `URLSearchParams`
(foreign keys included) and update the local state of the hook.

```tsx
import { useLocation, useSearchParams } from "react-router-dom";

import { createUseQueryParams } from "./queryparams/react/createUseQueryParams.ts";

// url key = name of the param (no getParam, no key function in this flavour)
// annotate arguments of encode / decode - types are inferred from default + encode
const useQueryParams = createUseQueryParams({
  text: { default: "", encode: (value: string) => value, decode: (value: string) => value },
  open: {
    default: false,
    encode: (value: boolean) => (value ? "1" : "0"),
    decode: (value: string) => value === "1",
  },
});

export default function Filters() {
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();

  // accepts: full url, path with query, "?a=b", "a=b" or URLSearchParams
  const { params, diff, setParam, setParams } = useQueryParams(location.search);

  const push = (next: URLSearchParams) => setSearchParams(next, { replace: true });

  return (
    <form>
      <input type="text" value={params.text} onChange={(e) => push(setParam("text", e.target.value))} />
      <input type="checkbox" checked={params.open} onChange={(e) => push(setParam("open", e.target.checked))} />
      {/* null / undefined = back to default */}
      <button type="button" onClick={() => push(setParams({ text: null, open: null }))}>
        reset
      </button>
      <pre>{JSON.stringify(diff)}</pre> {/* only values different than default */}
    </form>
  );
}
```

## 6. Core without a browser (server, tests, building links)

`createQueryParams()` returns pure functions, nothing touches `window`.

```ts
import createQueryParams from "./queryparams/core/queryParams.ts";

const qp = createQueryParams(
  {
    text: { default: "", getParam: "t", encode: (v: string) => v, decode: (v: string) => v },
    open: { default: false, getParam: "o", encode: (v: boolean) => (v ? "1" : "0"), decode: (v: string) => v === "1" },
  },
  (key, i?: number) => `${key}-${i}`, // optional
);

qp.decode("?t-1=abc&x=1", 1); //                 { text: "abc", open: false }
qp.diff("?t-1=abc&x=1", 1); //                   { text: "abc" }
qp.apply("?t-1=abc&x=1", { open: true }, 1); //  URLSearchParams "t-1=abc&x=1&o-1=1"  (new instance)
qp.apply("?t-1=abc&x=1", { text: "" }, 1); //    URLSearchParams "x=1"                (default -> removed)
qp.apply("?t-1=abc&x=1", { text: null }, 1); //  URLSearchParams "x=1"                (null -> removed)
qp.separate("?t-1=abc&x=1", 1); //               URLSearchParams "t-1=abc"            (governed keys only, sorted)
qp.urlKeys(1); //                                ["t-1", "o-1"]

// link to a page in given state
const href = `/list?${qp.apply("", { text: "abc", open: true }, 1)}`; // /list?t-1=abc&o-1=1
```

Every function accepts a full url, a path with query, `"?a=b"`, `"a=b"` or `URLSearchParams`.
`extractSearchParams(input)` is exported for the same conversion.

`core/toolsURLSearchParams.ts`: `mergeURLSearchParams`, `syncURLSearchParams`,
`compareNormalizedSearchParams`, `normalizeSearchParams`, `sortSearchParamsByKeyThenValue`,
`cloneSearchParams` - see the comments in the file.

## 7. Do not

- Do not edit `core/*.js`. They are generated from the `.ts` files next to them.
- Do not call the factories (`modURLSearchParams`, `createUseQueryParams`, `createQueryParams`)
  inside a React component. Call them once at module level.
- Do not write `URLSearchParams` handling for the governed keys by hand next to the library
  (`searchParams.get("t")`, `set("t", ...)`): use `params` and `setParam` / `setParams`.
- Do not call `setParam` several times in a row for one user action. Use `setParams({...})`:
  one url change, one render.
- Do not let `decode` throw and do not trust its input: the url is user input. Validate and fall back.
- Do not store secrets or large data in the url.
- Do not use two configs with the same url keys on one page. Use different `getParam` values or a key function.
