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
- the React redesign: one hook which subscribes to the url instead of two hooks, one of them with its
  own copy of the state. It removed both measured bugs of that copy (second `setParam` in one handler
  losing the first; a write erasing url changes made by anything else), gave `params` and decoded
  values a stable identity, and made the stores notice url changes made by a router
  (`tests/locationStore.test.ts`).

## Summary

| #   | Suggestion                                                              | Kind        | Breaking          |
| --- | ----------------------------------------------------------------------- | ----------- | ----------------- |
| 1   | `null` means "reset", so a param can't hold `null` (documented, open)   | limitation  | depends on choice |
| 2   | Safari: changes lost after 100 url changes in 10 seconds (error caught) | bug         | no                |
| 3   | Reading the state does the full work on every render (parked)           | performance | no                |
| 4   | One store per instance of a component, object ctx (parked)              | robustness  | no                |

Next: look at the "History limit demo" in a real Safari and choose between the options of number 2.
Number 1 is documented in the skill and left open; numbers 3 and 4 are parked on purpose.

## What the second review found

After the React redesign every suggestion was checked again against the current code
(`core/queryParams.ts`, `core/locationStore.ts`, `react/useQueryParams.ts`). None had become obsolete.
Suggestions 2, 3 and 4 come from that review. Number 2 is not caused by the redesign (the old hooks
wrote the url the same way); it was found by testing in a second browser engine.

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

## 2. Safari: typed characters are lost after 100 url changes in 10 seconds

Bug in one browser family. Partly handled, the main decision is open.

### Status

1. **Done: the error is caught.** `core/locationStore.ts` wraps `history.replaceState` /
   `pushState` in `try / catch`. A refused change no longer throws out of `setParam` (in React that was
   an uncaught error in an event handler). `navigate()` returns `false`, `onWriteRefused(listener)`
   reports every refused change, and the console gets one warning per page. The change itself is
   still lost: catching the error does not write the url.
2. **Done: a page to see it.** "History limit demo" in both flavours (`demo/*/history-limit.html`,
   linked from the homepage): an automatic test which changes the url N times a second until the
   browser refuses and measures when it accepts again, a field to type into, and counters (typed / in
   the field / in the url / refused). To be opened in Safari by the owner.
3. **Open: what to do about the lost changes.** Options A to E below. To be decided after looking at
   the demo in a real Safari.

### Issue

Safari (and every browser on iPhone / iPad: they all use its engine) refuses
`history.replaceState` / `pushState` after 100 calls within 10 seconds. The library changes the url
once for every change of a value, so once for every typed character.

Measured with the demo page in WebKit (Playwright), 260 characters typed as fast as possible:

```
                      typed    in the field    in the url    refused    uncaught errors
WebKit, React           260             100           100        160                  0
WebKit, native JS       260             260           100        160                  0
Chromium, both          260             260           260          0                  0
```

Automatic test at 20 changes a second: refused at change number 101, 5.2 seconds after the start;
accepted again 5 seconds later (so 10 seconds after the first change of the series).

- In React the field is controlled by the url, so every character after the 100th disappears.
- In native JS the field keeps the text, the url stops following: a reload or a copied link has old text.

The limit is 10 changes per second sustained. Normal typing (3 to 7 per second) does not reach it;
8 per second for 15 seconds was fine. It is reached by:

| What                                               | Changes per second | Reaches the limit        |
| -------------------------------------------------- | ------------------ | ------------------------ |
| normal typing                                      | 3 - 7              | no                       |
| a fast typist in a burst                           | 10 - 12            | only if kept up for 10 s |
| a key held down (delete, arrows in a number field) | about 30           | after about 3 seconds    |
| slider, drag, scroll, `mousemove` bound to a param | 60                 | in under 2 seconds       |
| `setParam` in a loop                               | unlimited          | at once                  |
| paste                                              | 1                  | no                       |

The allowance is one for the whole page: all fields, and a router doing its own history calls, share it.

### The fact every option has to deal with

Any option which **delays** a write (throttle, debounce, retry) leaves the address bar behind for a
moment. The address bar is the state. What happens in that moment depends on how the field is bound.
Measured with a throwaway test: a write delayed by 150 ms where each new call replaces the waiting
one (last wins), "abc" typed with 30 ms between keys:

```
React field bound as                  field after each key      field at the end    url at the end
value={params.text} (controlled)      "", "", ""                "c"                 ?t=c
defaultValue={params.text}            "a", "ab", "abc"          "abc"               ?t=abc
```

- A **controlled** field is put back to `params.text` by React after every change event. The url has
  not changed yet, so that is the old text: the typed character is removed at once, and the next key
  is added to the old text. This happens on every key, it needs no other update to trigger it.
  All React demos and the examples in `SKILL.md` are written this way.
- An **uncontrolled** field (`defaultValue`) and a field of a native JS page are owned by the browser:
  the delay does not hurt them. One smaller trap remains for them: code which refills the field from
  the url (the `render()` of the native JS demos) would put old text back when something else changes
  the url during the delay; "flush the waiting write before any other write" closes it.

So a delayed write is safe for controlled React fields only if reads can see the waiting value.

### Options

**A. Leave it: catch the error and document (this is the state today).**

Nothing more in the library. `SKILL.md` gets a rule: do not bind anything which changes faster than
10 times a second (slider, drag, scroll) directly to a param; debounce it in the component, and
expect that holding a key in a text field can lose characters in Safari.

- For: no new code, no new state, nothing to go wrong.
- Against: characters can be lost silently in one browser family, and it will not be seen when testing in Chrome.

**B. Throttle every write, for every browser, with the waiting value readable.**

One throttle in `navigate` for the whole page (first change at once, a burst spaced to one write per
~120 ms). The query string waiting to be written is kept in one variable and everything reads
`pending ?? window.location.search`.

- For: nothing is ever lost, in any browser, with any kind of field; the author does not have to
  remember anything; one code path tested everywhere; Safari never even throws.
- Against: one more remembered value in the library (the kind of thing which looks great until its
  first bug); the address bar is up to ~120 ms behind during a burst, so code reading
  `window.location` directly has to use the library's `getSearch()`; rules needed for `push`,
  back / forward and leaving the page.
- Not for Safari only: recognising Safari means reading the user agent, and a path used in one
  browser is tested in one browser.

**C. Write through, and only when the browser refuses keep the value and retry.**

Like B, but the waiting value exists only after a refusal; until then every change is written at once.

- For: the address bar is exact until the limit is really hit.
- Against: needs the same readable waiting value as B; depends on the browser throwing (a browser
  which silently ignores the call would not be noticed); Safari shows its error every time.

**D. Throttle per param, opt-in, declared in the config (the owner's idea).**

```ts
text: { default: "", key: "t", throttle: 150, encode: (v) => v, decode: (v) => v },
```

Only params declared with `throttle` are delayed: each new change replaces the waiting one, the last
one is written when the time has passed. No param without the option behaves differently from today.

The waiting write has to be stopped or flushed at these moments, all of which already have a place in the code:

- the component which uses it goes away: the store already knows when its last listener is gone
  (React unsubscribes on unmount). Write the waiting value at once if the path of the page is the
  same; drop it if the user went to another route (it would land in the url of the wrong page);
- back / forward, and a url changed by other code: all of it arrives through one function,
  `onLocationChange` in `core/locationStore.ts`. Drop the waiting value there;
- any immediate write (another param, `history: "push"`): flush the waiting value first, in the same change of the url.

- For: no change for existing params; the new behaviour exists only where it was asked for; no cache
  of the whole state.
- Against: opt-in, so forgetting it leaves the bug; and because of "the fact" above it works as it is
  only for native JS pages and uncontrolled React fields. For a controlled React field one of these
  has to be added:
  1. bind throttled params with `defaultValue` (then the field does not follow the back button or a
     reset unless it is given a `key` which changes);
  2. keep the text in the component's own `useState` and send it to the url through the throttle (a
     copy, but in the application, not in the library);
  3. let the library return the waiting value from `params` (which is B's variable, scoped to one param).

**E. A helper outside of the library.**

A small `useThrottledParam(value, setParam, ms)` hook shipped next to the library (or as a recipe in
`SKILL.md`): local state for the field + a delayed `setParam`, with the cancel rules of D. The core
and the store stay exactly as they are.

- For: zero risk for the library; it is option D2 packaged.
- Against: the author has to know to use it; native JS pages need their own few lines.

### Comparison

|                                             | A        | B                  | C                    | D                                   | E                           |
| ------------------------------------------- | -------- | ------------------ | -------------------- | ----------------------------------- | --------------------------- |
| characters can still be lost in Safari      | yes      | no                 | no                   | where not opted in                  | where not used              |
| new remembered value inside the library     | no       | yes, one           | yes, one             | only with D3                        | no                          |
| works with controlled React fields as it is | -        | yes                | yes                  | no (needs D1, D2 or D3)             | yes                         |
| author has to remember something            | the rule | no                 | no                   | `throttle` per param                | the helper                  |
| address bar can be behind                   | never    | ~120 ms in a burst | only after a refusal | the throttle time, for those params | the delay, for those fields |
| changes existing behaviour                  | no       | timing only        | no                   | no                                  | no                          |

### How to decide

Open `demo/react/history-limit.html` and `demo/vanilla/history-limit.html` in Safari, run the
automatic test at 20 a second, then type normally, then hold a key down. If normal typing never loses
anything and only the held key does, A (perhaps with E as a recipe) may be enough for form-like
state. If it is easy to hit in real use, B is the only option which needs nothing from the author.

Whatever is chosen: add WebKit as a second project in `playwright.config.ts` (and to
`playwright install` in `.github/workflows/tests.yml`), so the behaviour in Safari's engine is tested
in CI. Today the browser tests run in Chromium only, which is why this went unnoticed.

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
