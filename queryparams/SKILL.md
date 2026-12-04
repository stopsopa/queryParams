---
name: queryparams
description: Keep application state (form values, filters, tabs, pagination, state of repeated components) in the url query string as typed values with defaults, using the files in this directory - plain TypeScript / JavaScript (native ES modules, no bundler needed) or React hooks. Use when the user asks to store / sync / persist state in the url, query string, search params or "GET params", wants shareable or reload-proof urls, or when the project already contains queryParams.ts, locationStore.ts or useQueryParams.ts.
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

| File                       | What it is                                                               | Needs |
| -------------------------- | ------------------------------------------------------------------------ | ----- |
| `core/queryParams.ts`      | pure logic: config -> `decode`, `diff`, `apply`, `separate`, `remove`    | -     |
| `core/locationStore.ts`    | browser binding without a framework: read / write / subscribe            | -     |
| `core/*.js`, `core/*.d.ts` | the same two files transpiled + their types, GENERATED - never edit them | -     |
| `react/useQueryParams.ts`  | React hook: subscribes the component to the url, no router needed        | react |

Which files for which project:

| Project                                | Copy                                                  | Import from                             |
| -------------------------------------- | ----------------------------------------------------- | --------------------------------------- |
| plain html page, no build step         | `core/*.js` (+ `core/*.d.ts` for types in the editor) | `./queryparams/core/queryParams.js`     |
| TypeScript without React (any bundler) | `core/*.ts`                                           | `./queryparams/core/queryParams.ts`     |
| React                                  | `core/*.ts` + `react/*.ts`                            | `./queryparams/react/useQueryParams.ts` |

The `.ts` files import each other with the `.ts` extension. TypeScript needs
`"allowImportingTsExtensions": true` (default in Vite templates).

## 2. The config (same for every flavour)

```ts
{
  text: {
    default: "",                      // used when the key is not in the url; defines the type of the param
    fastChanging: true,               // optional: this value can change many times a second (a text input)
    key: "t",                    // key in the url - as short as possible (falls back to the name "text")
    encode: (value) => value,         // value -> string for the url
    decode: (value) => value,         // string from the url -> value
  },
  page: {
    default: 1,
    key: "p",
    history: "push",                  // optional: the back button of the browser undoes a change of this param
    encode: (value) => String(value),
    decode: (value) => Number(value),
  },
  tags: {
    default: [] as string[],          // cast the default when the type cannot be inferred from the literal
    key: "g",
    // list as comma separated values: ?g=red,green  (when a value can't contain a comma)
    encode: (value) => value.join(","),
    decode: (value) => value.split(",").filter(Boolean),
    // JSON.stringify() works as well, for any content, but the url gets ugly: ?g=%5B%22red%22,%22green%22%5D
    // encode: (value) => JSON.stringify(value),
    // decode: (value) => JSON.parse(value),
  },
  open: {
    default: false,
    key: "o",
    encode: (value) => (value ? "1" : "0"),
    decode: (value) => value === "1",
  },
}
```

Recommendations for the config:

- **Use the shortest possible keys in the url** (`key: "t"`, not `"text"` or `"searchText"`):
  one or two characters. Urls have limited length, repeated components multiply every key
  (`t-1`, `t-2`...), and a short url is easier to read and share. The long, descriptive name stays
  in the code (`params.text`, `setParam("text", ...)`), only the url gets the short one.
  Keys have to be unique among all configs used on one page.
- **Keep the encoded values short and readable too**: `"1"` / `"0"` for booleans, comma separated
  list for arrays of simple values. `JSON.stringify` only when the structure really needs it
  (nested objects, values which may contain a comma): it works, but the url is ugly.
- **Add `fastChanging: true` to every param which can change many times a second**: anything bound
  to a text input or a textarea (a key held down repeats about 30 times a second), a slider, a
  position while dragging or scrolling.

  ```ts
  text: { default: "", key: "t", fastChanging: true, encode: (value) => value, decode: (value) => value },
  ```

  With it a change refused by the browser (see "The browser can refuse a change" below) is kept by
  the library: `params` has the new value at once, the field keeps showing what was typed, and the
  url is written a moment later. It is adaptive: until a browser actually refuses, nothing is
  different, so in a browser which never refuses (Chromium) the flag does nothing. It costs nothing
  to add and it is easy to forget: when in doubt, add it. Not needed for checkboxes, radios, selects,
  tabs, page numbers.

  Two things to know when it is used: for a few seconds after a burst the address bar can be behind
  the state (read the state from `params`, not from `window.location`); and a value which is still
  waiting is dropped, not written, when the user goes back / forward, something else changes the url,
  or the component is unmounted.

- **Validate in `decode`**: the url is user input. Accept only known options, and for anything else
  return the default or simply throw: when `decode` throws, the library uses the default of that param.

### `null` means reset: what to do when `null` is one of the values

`null` given to a setter does not set `null`. It means **"back to the default"**: the key is
removed from the url and the param has its `default` again.

```ts
setParam("status", null); //                 back to the default, whatever it is
setParams({ status: null, text: null }); //  several at once
```

That is convenient for a reset button (the code does not have to know the default). The consequence:
**a param can't hold `null` as a real value, unless `null` is its default.** A filter with the choices
"active" (the default), "archived" and "no status", where "no status" is `null` in the code, does not
work: choosing "no status" calls `setParam("status", null)`, the key is removed, and the filter is
back on "active". Nothing fails, the choice just can't be made.

This is a known limitation, and the design question behind it is open (see the "Null and reset demo"
among the demos, which shows the problem and both ways below in three tabs). The library will not
warn you. **When a param you are adding can be `null`, decide for that param which of the two ways
fits, and say in one sentence which one you took and why:**

**1. A value of your own instead of `null`** (the default choice):

```ts
type Status = "active" | "archived" | "none";

status: {
  default: "active" as Status,
  key: "s",
  encode: (value) => value,
  decode: (value) => (value === "archived" || value === "none" ? value : "active"),
},

setParam("status", "none"); //  ?s=none   - chosen like any other value
setParam("status", null); //    reset still works: back to "active"
```

Choose it when "empty" is one of several equal choices and something else is the default, and when
the url should say what is selected (`?s=none`). If the rest of the application needs `null`,
convert at the edge: `const status = params.status === "none" ? null : params.status`.

**2. Make `null` the default:**

```ts
type Status = "active" | "archived" | null;

status: {
  default: null as Status,
  key: "s",
  encode: (value) => value ?? "",
  decode: (value) => (value === "active" || value === "archived" ? value : null),
},

setParam("status", "archived"); //  ?s=archived
setParam("status", null); //        key removed, params.status === null
```

Here "choose `null`" and "back to the default" are the same thing, so nothing is lost. Choose it
when "nothing selected" is the natural starting state (an optional filter, an optional id of an
opened item). `encode` is never called with the default, so its `null` branch is only for the types.

Don't work around it in other ways (encoding `null` as a string while keeping it out of the
default, calling `qp.apply` by hand): the setter still receives `null` and still resets.

Related: a value **equal to the default** is never in the url either. A radio group needs no special
reset: selecting the radio of the default value removes the key.

### A list of values: one key, one value

The library keeps **one value per key**. The form with a repeated key (`?g=red&g=green`, what an html
`<form>` produces for a multiple select or checkboxes with the same name) is not used: of such a url
only the first value of a key of the config is read, and the first write replaces all of them with
one. Keys which are not in the config are never touched, repeated or not.

Put a list into one value instead. From the shortest and most readable to the most general:

```ts
// 1. comma separated - simple values which can't contain a comma: ids, enums, numbers.   ?g=red,green
tags: {
  default: [] as string[],
  key: "g",
  encode: (value) => value.join(","),
  decode: (value) => value.split(",").filter(Boolean),
},

// 2. another separator when a comma can appear in a value (pick one which can't).         ?g=a,b~c
encode: (value) => value.join("~"),
decode: (value) => value.split("~").filter(Boolean),

// 3. JSON - any content, nested structures. Works, the url is ugly.                       ?g=%5B%22red%22,%22green%22%5D
encode: (value) => JSON.stringify(value),
decode: (value) => JSON.parse(value),

// 4. a lot of data: compressed, see the next section
```

For numbers add the conversion: `decode: (value) => value.split(",").map(Number).filter(Number.isFinite)`.

When urls with repeated keys already exist (old links, a plain html form submitting to the page),
convert them once when the page starts, before anything reads the state:

```ts
import { navigate } from "./queryparams/core/locationStore.ts";

const search = new URLSearchParams(window.location.search);
const all = search.getAll("g"); // ["red", "green"]

if (all.length > 1) {
  navigate(qp.apply(search, { tags: all })); // ?g=red&g=green  ->  ?g=red,green
}
```

In React get `qp` from the factory: `const { useQueryParams, qp } = createUseQueryParams(config)`.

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
    key: "f",
    // JSON -> compressed string made of characters safe for the url
    encode: (value: Filters) => LZString.compressToEncodedURIComponent(JSON.stringify(value)),
    decode: (value: string): Filters => {
      const json = LZString.decompressFromEncodedURIComponent(value);
      // damaged value: just throw, the library then uses the default
      if (!json) throw new Error("not lz-string");
      return JSON.parse(json);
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

- **A broken url never breaks the page.** When `decode` throws, that param gets its default. To see
  such cases pass `{ onError: console.warn }` as the third argument of the factory.
- **Mistakes in the config are reported at once.** Two params with the same key in the url (or an
  empty key) throw an error when the config is created, with the names of both params.
- **The browser can refuse a change, `fastChanging: true` protects from it.** Safari (and every browser
  on iPhone / iPad) allows 100 changes of the url in 10 seconds and refuses the rest until the time has
  passed. A refused change of a normal param is lost (nothing crashes; `onWriteRefused(listener)` from
  `core/locationStore` reports it). A param defined with `fastChanging: true` does not lose it: see the
  recommendations above.
- **Default is not written to the url.** Setting a value which encodes to the same string as the
  `default` removes the key (so it works for any type: `Set`, `Date`, objects). Reading a missing key gives the `default`. Urls stay short.
- **One state, one url.** The keys are always written in the order in which the params are defined in
  the config, whatever the order in which the user changed them. Two people in the same state have the same url.
- **Foreign keys are never touched.** Only the keys from the config are read, written or removed.
- **Readable urls.** `:` `,` `/` are written as they are (`?p=https://a/b,c:d`), not as `%3A` `%2C` `%2F`.
  Automatic, nothing to call or remember. One exception, on purpose: a `,` or `:` which is the very last
  character of the url stays encoded, because chat and e-mail applications cut such a character off a link.
- **Types come from `default`.** `params.page` is `number`, `setParam("page", "2")` is a type error.
  Arguments of `encode` / `decode` need no annotations. The same config object works in every flavour.
  Needs TypeScript 5.4 or newer.
- **The back button.** By default a change replaces the current entry of the browser history (right for
  typing: no entry per keystroke). A param defined with `history: "push"` adds an entry, so the back
  button returns to its previous value. Use it for steps the user thinks of as "going somewhere": page
  number, selected tab, opened item. Not for text inputs. Going back / forward updates the page on its own.

## 3. Native JS / TypeScript without a framework

```html
<input type="text" id="text" />
<input type="checkbox" id="open" />

<script type="module">
  import { createQueryParams } from "./queryparams/core/queryParams.js";
  import { createLocationStore } from "./queryparams/core/locationStore.js";

  const qp = createQueryParams({
    text: { default: "", key: "t", encode: (v) => v, decode: (v) => v },
    open: { default: false, key: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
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
keys), `setParam(name, value)`, `setParams(updates)`, `remove()` (removes all its keys from the url),
`subscribe(listener)` (returns unsubscribe), `destroy()`.

Two more functions from `locationStore`, for things a single store can't do:

```js
import { navigate, onLocationChange } from "./queryparams/core/locationStore.js";

// write any query string / URLSearchParams to the url, all stores get notified
navigate(qp.remove(window.location.search)); // e.g. the url without the keys of this config

// called after every change of the url (also browser back / forward)
onLocationChange(() => console.log(window.location.search));
```

## 4. React

The url is the state. The hook subscribes the component to the url (React's `useSyncExternalStore`),
there is no copy of the values in React state. No router is needed and nothing has to be passed in.

```tsx
import { createUseQueryParams } from "./queryparams/react/useQueryParams.ts";

// OUTSIDE of the component - the factory creates the hook once
const { useQueryParams } = createUseQueryParams({
  text: { default: "", key: "t", encode: (value) => value, decode: (value) => value },
  open: { default: false, key: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
});

export default function Filters() {
  const { params, setParam, setParams } = useQueryParams();

  return (
    <form>
      <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />
      <input type="checkbox" checked={params.open} onChange={(e) => setParam("open", e.target.checked)} />
      {/* many params, one url change, one render. null = back to default */}
      <button type="button" onClick={() => setParams({ text: null, open: null })}>
        reset
      </button>
    </form>
  );
}
```

What the hook returns:

| Name           | What it is                                                                 |
| -------------- | -------------------------------------------------------------------------- |
| `params`       | typed values, defaults filled in                                           |
| `diff`         | only the values different than default                                     |
| `searchParams` | `URLSearchParams` with only the keys of this hook                          |
| `setParam`     | `setParam("text", "abc")`, `null` = back to default                        |
| `setParams`    | several values, one url change                                             |
| `remove`       | removes all keys of this hook from the url (see repeated components below) |

What you can rely on:

- **A component rerenders only when its own keys change in the url.** Two components using two
  different configs don't rerender each other. No `React.memo`, `useCallback` or passing of
  `location` is needed for that.
- **`setParam`, `setParams`, `remove` are the same functions on every render** and `params` is the same
  object until its keys change: safe as props and in dependency arrays.
- **Every write starts from the url as it is at that moment.** Calling `setParam` several times in one
  handler works (prefer `setParams`: one render), and other keys of the url are never lost.
- Works on the server (SSR): there `params` are the defaults, or the values of the request when you
  give it a memory location (see "Where the query string lives" below).

### Many instances of one component on a page

Pass a key function as the second argument of the factory. Then the hook takes the index (or id) of
the instance, and TypeScript requires it.

```tsx
const { useQueryParams } = createUseQueryParams(
  {
    text: { default: "", key: "t", encode: (value) => value, decode: (value) => value },
    open: { default: false, key: "o", encode: (value) => (value ? "1" : "0"), decode: (value) => value === "1" },
  },
  (key, i: number) => `${key}-${i}`, // url keys: t-1, o-1, t-2, o-2 ...
);

function Item({ i }: { i: number }) {
  const { params, setParam, remove } = useQueryParams(i);

  return (
    <div>
      <input type="text" value={params.text} onChange={(e) => setParam("text", e.target.value)} />
      {/* removes t-i and o-i from the url */}
      <button type="button" onClick={remove}>
        remove
      </button>
    </div>
  );
}

function List() {
  return [1, 2, 3].map((i) => <Item key={i} i={i} />);
}
```

Typing in one `Item` rerenders only that `Item`.

Keep the index a string or a number. A value equal to its default has no key in the url, so don't
derive "which instances exist" from the keys present in the url: an instance with everything at
default would disappear. Keep the list in its own param:

```tsx
const { useQueryParams: useList } = createUseQueryParams({
  ids: {
    default: [] as number[],
    key: "l",
    encode: (value) => value.join(","),
    decode: (value) => value.split(",").map(Number).filter(Number.isInteger),
  },
});
```

### Together with a router

The hook does not need a router, but it lives well next to one: the router owns the path, this
library owns the query string.

- The library notices url changes made by the router (`history.pushState`) on its own in browsers
  with the Navigation API (Chrome, Edge, recent Safari and Firefox), and always for back / forward.
- For other browsers tell it after a navigation, e.g. with react-router:

  ```tsx
  import { notify } from "./queryparams/core/locationStore.ts";

  const location = useLocation();
  useEffect(() => notify(), [location]);
  ```

- A component which needs the whole query string (to build a link carrying the current state):
  `useLocationSearch()` from the same file. It rerenders on every url change, so use it sparingly.

### Where the query string lives

By default it is the address bar (`https://example.com/list?t=abc`) and there is nothing to set up.
For the other cases pass a `location` in the options, the third argument of the factory. The same
option works for `createQueryParams` (native JS) and `createUseQueryParams` (React).

```ts
import { createHashLocation, createMemoryLocation } from "./queryparams/core/locationStore.ts";

// hash router: the application keeps path and query inside the hash  ->  /app#/users/5?t=abc
const { useQueryParams } = createUseQueryParams(config, undefined, { location: createHashLocation() });

// no browser at all: tests, a query string which is not the page's own
const location = createMemoryLocation("?t=abc");
const store = createLocationStore(createQueryParams(config, undefined, { location }));
store.setParam("text", "def");
location.getSearch(); // "?t=def"

// server rendering with the values of the request (one location per request)
const requestLocation = createMemoryLocation(new URL(request.url).search);
```

- With a key function it is the third argument too: `createUseQueryParams(config, keyFn, { location })`.
- `useLocationSearch(location)` takes the same object when it is not the address bar.
- Your own place (a router's state, `sessionStorage`): any object with `getSearch()`, `setSearch(search, history)`
  and `subscribe(listener)`, see `QueryLocation` in `core/queryParams.ts`.

## 5. Core without a browser (server, tests, building links)

`createQueryParams()` returns pure functions, nothing touches `window`. The first argument of each
is a full url, a path with query, `"?a=b"`, `"a=b"` or `URLSearchParams`.

```ts
import { createQueryParams } from "./queryparams/core/queryParams.ts";

const qp = createQueryParams(
  {
    text: { default: "", key: "t", encode: (v) => v, decode: (v) => v },
    open: { default: false, key: "o", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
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

## 6. Do not

- Do not edit `core/*.js` and `core/*.d.ts`. They are generated from the `.ts` files next to them.
- Do not use default imports (`import createQueryParams from ...`). Everything in the library is a named
  export: `import { createQueryParams } from ...`.
- Do not call the factories (`createUseQueryParams`, `createQueryParams`)
  inside a React component. Call them once at module level.
- Do not copy `params` into `useState`. The url is the state; a copy gets out of sync.
- Do not modify decoded values in place (`params.tags.push(...)`): they are read only, TypeScript
  rejects it. Pass a new value: `setParam("tags", [...params.tags, "x"])`.
- Do not write `URLSearchParams` handling for the governed keys by hand next to the library
  (`new URLSearchParams(...)`, `get("t")`, `set("t", ...)`): use `params`, `setParam` / `setParams`,
  `qp.apply` / `qp.remove`.
- Do not call `setParam` several times in a row for one user action. Use `setParams({...})`:
  one url change, one render.
- Do not trust the input of `decode`: the url is user input. Validate; throwing is fine (the default is used).
- Do not use long descriptive keys in the url (`key: "selectedCategories"`). One or two characters.
- Do not rely on repeated keys (`?g=red&g=green`) for the params of the config: one key holds one value.
  A list goes into one value (`?g=red,green`).
- Do not store secrets or large data in the url.
- Do not use two configs with the same url keys on one page. Use different `key` values or a key function.
