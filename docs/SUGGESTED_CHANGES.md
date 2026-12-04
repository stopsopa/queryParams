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
- the place where the query string lives is replaceable (`location` in the options of the factory):
  the address bar by default, `createHashLocation()` for hash routers, `createMemoryLocation()` for
  tests, server rendering and query strings which are not the page's own
  (`tests/locationStore.test.ts`, `tests/useQueryParams.test.ts`);
- repeated keys (`?a=1&a=2`): decided, not a defect. One key holds one value; `SKILL.md` documents it,
  shows how to keep a list in one value and how to convert existing urls with repeated keys;
- the key of a param in the url is declared as `key` (`{ default: "", key: "t", ... }`); the old name
  `getParam` read like a function and is gone, without an alias;
- everything in the library is a named export, there are no default exports
  (`import { createQueryParams } from ...`, `import { createLocationStore, navigate } from ...`);
- `toolsURLSearchParams.ts`, which the library stopped using, moved out of the skill directory to
  `extras/`. The library is now two core files, their `.js`, and one React file;
- types for the `.js` files: `core/*.d.ts` are generated next to `core/*.js` and committed, checked by
  `pnpm transpile:check`; `tests/declarations.test.ts` typechecks a JavaScript project against them.
  `VERSION` is exported from the core and has to equal the version in `SKILL.md`;
- unit tests of the React hook in a browser-like environment (`tests/useQueryParams.dom.test.ts`,
  jsdom): rerenders only for own keys, stable setters, repeated components, unmount, the address bar
  with back button. They run in `pnpm test`, so also in GitHub Actions;
- the Safari limit (100 changes of the url in 10 seconds, the rest refused): the library catches the
  refusal (`onWriteRefused()`), and a param defined with `fastChanging: true` does not lose the refused
  change: it is kept, everything reads the state from it, and it is written a moment later. Adaptive
  (nothing is different until a browser refuses, so Chromium is not affected), dropped instead of
  written when the address bar is changed by something else or the component is unmounted. This is
  the owner's design, reached after discussing a global throttle, catch-and-retry, a per-param throttle
  and a helper outside of the library. Verified in WebKit, see suggestion 2 for the numbers
  (`tests/locationStore.test.ts`, "History limit demo");
- the React redesign: one hook which subscribes to the url instead of two hooks, one of them with its
  own copy of the state. It removed both measured bugs of that copy (second `setParam` in one handler
  losing the first; a write erasing url changes made by anything else), gave `params` and decoded
  values a stable identity, and made the stores notice url changes made by a router
  (`tests/locationStore.test.ts`).

## Summary

| #   | Suggestion                                                            | Kind        | Breaking          |
| --- | --------------------------------------------------------------------- | ----------- | ----------------- |
| 1   | `null` means "reset", so a param can't hold `null` (documented, open) | limitation  | depends on choice |
| 2   | Run the browser tests in WebKit too                                   | tests       | no                |
| 3   | Reading the state does the full work on every render (parked)         | performance | no                |
| 4   | One store per instance of a component, object ctx (parked)            | robustness  | no                |

Open: number 2 (worth doing: it would have caught the Safari problem). Number 1 is documented in the
skill and left open; numbers 3 and 4 are parked on purpose.

## What the second review found

After the React redesign every suggestion was checked again against the current code
(`core/queryParams.ts`, `core/locationStore.ts`, `react/useQueryParams.ts`). None had become obsolete.
Suggestions 3 and 4 come from that review, and so did the Safari limit, which is solved now.

---

## 1. `null` means "reset", so a param can't hold `null`

Limitation. From reading. `core/queryParams.ts`, `apply`.

### Decision: no change in the library for now, the skill explains it

The owner could not settle on A, B or C below: each has a cost which feels wrong. So the library
stays as it is (`null` passed to a setter means "reset"), and `SKILL.md` has a section
("`null` means reset") which tells an AI agent that the limitation exists, shows the ways to live with
it which work today, and leaves the choice to the agent case by case. This item stays open: the
three designs below are kept for the day one of them is chosen.

There is also a page to see it: "Null and reset demo" (`demo/*/null-reset.html`, linked from the
homepage). Three tabs with the same filter: the problem (choose "low", then "no priority", and the
selection jumps back to "high"), and the two ways which work today (a value of its own; `null` as
the default). A box under each filter says whether the state is what was chosen.

### Issue

A setter treats `null` as "back to the default": `setParam("status", null)` removes the key from the
url. That is convenient, but it means `null` can't be a value of a param, unless it is the default.

A filter with three radio buttons, where "no status" is `null` in the code and the default is "active":

```tsx
type Status = "active" | "archived" | null;

const { useQueryParams } = createUseQueryParams({
  status: {
    default: "active" as Status,
    key: "s",
    encode: (value) => (value === null ? "none" : value),
    decode: (value) => (value === "none" ? null : (value as Status)),
  },
});

function Filter() {
  const { params, setParam } = useQueryParams();

  return (
    <>
      <input type="radio" checked={params.status === "active"} onChange={() => setParam("status", "active")} />
      <input type="radio" checked={params.status === "archived"} onChange={() => setParam("status", "archived")} />
      <input type="radio" checked={params.status === null} onChange={() => setParam("status", null)} />
    </>
  );
}
```

| click on     | expected                           | today                                                 |
| ------------ | ---------------------------------- | ----------------------------------------------------- |
| first radio  | url without `s`, status `"active"` | the same (value equal to default is not written)      |
| second radio | `?s=archived`                      | the same                                              |
| third radio  | `?s=none`, status `null`           | **url without `s`, status `"active"`**: read as reset |

The third radio can never be selected: `encode` is not even called for `null`.

When the default itself is `null` there is no conflict: resetting and setting `null` are the same thing.

### Solution

Three ways. A and B both keep a special value which means "reset" (`null`, or a `RESET` constant).
C, at the end, has no special value at all and is the recommended one.

**A. Keep `null` as "reset" and don't use `null` as a value (no change in the library).**

The empty choice gets a value of its own. The url is also clearer with a word in it:

```tsx
type Status = "active" | "archived" | "none";

status: { default: "active" as Status, key: "s", encode: (value) => value, decode: (value) => value as Status },
```

```tsx
// setting: every radio sets its own value
<input type="radio" checked={params.status === "active"} onChange={() => setParam("status", "active")} />
<input type="radio" checked={params.status === "archived"} onChange={() => setParam("status", "archived")} />
<input type="radio" checked={params.status === "none"} onChange={() => setParam("status", "none")} />

// resetting: null. Both lines do the same - the first radio IS the default
<button onClick={() => setParam("status", null)}>reset</button>
<button onClick={() => setParam("status", "active")}>reset</button>
```

A radio group needs no special "reset" at all: choosing the radio of the default value removes the
key from the url by itself. `null` is for a reset button, where the code should not have to know what
the default is, and for `setParams({ status: null, text: null })` to clear several params at once.

What to do: write this rule into the comment of `ParamUpdates` and into `SKILL.md` ("`null` always
means reset; for an empty choice use a value of your own, like `"none"`").

**B. An explicit `RESET`, and `null` becomes an ordinary value (breaking).**

The library exports a constant and stops giving `null` a meaning:

```tsx
import { RESET } from "./queryparams/core/queryParams.ts";

type Status = "active" | "archived" | null;

// setting: null is passed to encode like any other value
<input type="radio" checked={params.status === "active"} onChange={() => setParam("status", "active")} />
<input type="radio" checked={params.status === "archived"} onChange={() => setParam("status", "archived")} />
<input type="radio" checked={params.status === null} onChange={() => setParam("status", null)} /> // ?s=none

// resetting
<button onClick={() => setParam("status", RESET)}>reset</button>
<button onClick={() => setParams({ status: RESET, text: RESET })}>reset all</button>
```

What to change: `export const RESET = Symbol("queryparams.reset")`; `ParamUpdates<C>` becomes
`C[K] | ReadonlyValues<C[K]> | typeof RESET`; in `apply` the test `value === null` becomes
`value === RESET`. Every existing `setParam(x, null)` which meant "reset" has to become `RESET`;
TypeScript reports them for params whose type has no `null` (that is all of them today). The demos,
`tests/` and the examples of `SKILL.md` use `null` for reset in about ten places.

**C. No special value: resetting is its own function (recommended, breaking).**

The observation: resetting is not a kind of value, it is an action. And the library already has that
action in two forms: setting a param to its default value removes the key, and `remove()` removes
all keys of a store / a hook. So nothing has to be smuggled through `setParam`:

```tsx
type Status = "active" | "archived" | null;

const { params, setParam, reset } = useQueryParams();

// setting: values only. null is a value like any other
<input type="radio" checked={params.status === "active"} onChange={() => setParam("status", "active")} />
<input type="radio" checked={params.status === "archived"} onChange={() => setParam("status", "archived")} />
<input type="radio" checked={params.status === null} onChange={() => setParam("status", null)} /> // ?s=none

// resetting: by name, nothing to import, no need to know the default
<button onClick={() => reset("status")}>reset status</button>
<button onClick={() => reset("status", "text")}>reset two</button>
<button onClick={() => reset()}>reset all</button>
```

- `reset(...names)` on the store and on the hook: removes the keys of the named params in one url
  change; without arguments all of them, which is exactly today's `remove()` (`remove` stays as the
  name which reads right for deleting an instance of a repeated component).
- `setParam` / `setParams` / `apply` take values only: `null` goes to `encode` like anything else.
  `ParamUpdates<C>` loses `| null`.
- Resetting some params and setting others in one url change stays possible without anything new:
  a value equal to the default removes the key, and the defaults are available as `qp.defaults`
  (to add): `setParams({ text: "abc", status: qp.defaults.status })`.
- Migration is the same as for B (every `setParam(x, null)` which meant reset becomes
  `reset("x")`, TypeScript reports them), but the result has one concept less instead of one more.

|                             | A                               | B                                    | C                             |
| --------------------------- | ------------------------------- | ------------------------------------ | ----------------------------- |
| change in the library       | none, documentation             | `RESET` constant, `null` not special | `reset()`, `null` not special |
| existing code               | keeps working                   | every reset is rewritten             | every reset is rewritten      |
| a param which can be `null` | only when `null` is the default | works                                | works                         |
| what a reset looks like     | `setParam("status", null)`      | `setParam("status", RESET)`          | `reset("status")`             |
| special values to know      | `null`                          | `RESET` (and an import)              | none                          |

---

## 2. Run the browser tests in WebKit too

Tests. Left over from "Safari: changes lost after 100 changes of the url in 10 seconds", which is solved.

### Issue

The Playwright tests run in Chromium only, and Chromium never refuses fast changes of the url. That
is why the Safari limit was not noticed for so long, and it means the fix (`fastChanging: true`) is
covered in CI only by unit tests with a simulated browser. It was verified in WebKit by hand:

```
a key held down for 7.5 seconds (230 characters), WebKit
                     typed   in the field   in the state   in the address bar          refused
React, as usual        230            100            100   100                         130 times
React, fastChanging    230            230            230   100, and 230 seven s later    6 times
native JS, as usual    230            230            100   100                         130 times
native JS, fastChanging 230           230            230   100, and 230 seven s later    7 times
```

### Solution

- Add a second project to `playwright.config.ts`: `{ name: "webkit", use: devices["Desktop Safari"] }`,
  and `webkit` to `playwright install` in `.github/workflows/tests.yml`.
- Add the measurement above as a test of the "History limit demo", run only in the WebKit project:
  hold a key for 7 seconds in the tab with `fastChanging: true` and expect typed = in the field = in the
  state, and "in the address bar" equal to them a few seconds later; in the tab without it expect the loss.
- Cost: the whole suite runs twice (about 15 seconds more locally), CI downloads one more browser.

---

## 3. Reading the state does the full work on every render

Performance. From reading. `core/locationStore.ts`, `getParams`.

### Decision: parked, on purpose

Not to be done now. Reasons of the owner of the project:

- It is premature optimisation: nothing is slow, the cost was found by reading the code, not by measuring.
- Every such fix is one more thing "remembered" or "cached". The library already has two of them
  (decoded values, the `params` object) because React required them. Each next one looks like a great
  idea until the first bug it causes: a cache which is not invalidated in some case shows old state,
  and that is the worst kind of bug for a library whose whole point is that the url is the truth.

Come back to it only with a measurement: a real page where reading the state shows up in a
profiler. The description below stays so that the idea does not have to be found again.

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

## 4. One store per instance of a component, and per render for object ctx

Robustness. From reading. `react/useQueryParams.ts`, `useMemo(() => createLocationStore(loose, ctx), [ctx])`.

### Decision: parked, on purpose

Not to be done now: premature optimisation. The current behaviour is correct, only slightly wasteful,
and the fix is one more cache (a map of stores) with its own ways to go wrong: it never shrinks unless
entries are removed, removing an entry while a component still uses that store brings back two
stores, and shared stores make one component's lifetime matter to the others.

If only one part is ever wanted, take the one without runtime code: restrict the index in the types
to `string | number`, so `useQueryParams({ id })` does not compile. That removes the only real trap
here (a new store and a new subscription on every render) and cannot introduce a runtime bug.

The description below stays so that the idea does not have to be found again.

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
