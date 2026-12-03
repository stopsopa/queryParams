# queryParams: design plan

Home base for a JavaScript library that stores structured, typed data in the URL query string.
Repository: `git@github.com:stopsopa/queryParams.git`.

This file is the single place where the design of this project is collected. Update it when a decision changes.

Status: **plan only, nothing is implemented yet.** Open decisions are listed in section 11.

## 1. Goal

- The library already exists, but it lives inside the demo app of another repository
  (`select-component/vite-project/src/pages/`), so it cannot be reused or refactored cleanly.
- This repository becomes its home: library source, demos, tests and the published demo site.
- Two flavours of the same library:
  - **TypeScript / vanilla**: framework-free. After transpiling to plain JS it can be loaded
    directly in a browser as a native ES module, or imported through a bundler.
  - **React**: the same behaviour exposed as hooks.
- Two canonical demos, each built in both flavours (4 demo pages in total), linked from one homepage.
- Demos are built and published by GitHub Actions (GitHub Pages).
- Playwright tests cover the demos.
- Tooling: pnpm, Vite (already scaffolded), esbuild for the vanilla transpile, gcp-css for styling.

## 2. Where the code comes from

Source project: `__linked/STOPSOPA__select-component/vite-project/` (`__linked/` is a gitignored
symlink folder, restored with `ai linkrepo restore __linked.json`).

The two canonical demos are the last two links of its `src/App.tsx`:

| Demo                   | Route                 | Component                                          |
| ---------------------- | --------------------- | -------------------------------------------------- |
| UrlSerialiser Demo     | `/url-serialiser`     | `src/pages/UrlSerialiser.tsx`                      |
| UrlSerialiser Mod Demo | `/url-serialiser-mod` | `src/pages/params/ModURLSearchParamsComponent.tsx` |

Ingredients behind them:

| File (under `src/pages/`)             | Role                                                                                                    | Used by  | Depends on React |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------- | ---------------- |
| `createUseQueryParams.tsx`            | hook factory: `config -> useQueryParams(urlInput)`; returns `params`, `diff`, `setParam`, `setParams`   | Demo 1   | yes              |
| `params/modURLSearchParams.ts`        | hook factory with short URL keys (`getParam`) and a key function for indexed/repeated components        | Demo 2   | yes              |
| `params/toolsURLSearchParams.ts`      | pure helpers: merge, clone, normalize, compare, sort, sync of `URLSearchParams`                         | Demo 2   | no               |
| `params/toolsURLSearchParams.test.ts` | `node:test` unit tests for the helpers                                                                  | -        | no               |
| `params/skill.md`                     | short prompt describing how to use the pattern                                                          | -        | -                |

Also relevant from the source project: `main.tsx` (BrowserRouter with computed basename, optional
StrictMode toggle), `vite.config.ts` (`base: "./"`), `App.e2e.ts` (Playwright style used there).

Present in the same folder but **not** used by the two canonical demos, so not ported for now:
`createUrlObject.tsx` (`queryApply`), `useUrlGet.ts` (per-key hook with serializers), `namesSource.ts`.

## 3. How the existing library works (what must be preserved)

A config object describes every value kept in the URL:

```ts
{
  text:      { default: "",    getParam: "t",  encode: (v) => v, decode: (v) => v },
  checkboxA: { default: false, getParam: "c1", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
}
```

- `default`: value used when the key is absent from the URL. Its type is the type of the param.
- `encode` / `decode`: value to string and back.
- `getParam` (Mod variant only): the short key used in the URL.
- **Default elision**: setting a value equal to its default removes the key from the URL
  (compared with `JSON.stringify`). The URL stays short; `params` still returns the default.
- **Foreign keys are left untouched**: only keys governed by the config are read or written.

Variant 1, `createUseQueryParams(config)` (Demo 1):

- `useQueryParams(urlInput)` accepts a full URL, a path, `?a=b`, `a=b` or a `URLSearchParams`.
- Keeps its own state copy; `setParam` / `setParams` return the next `URLSearchParams`.
  It does not write to the URL itself, the caller pushes the result to the router.
- Also returns `diff`: only the keys whose value differs from the default.

Variant 2, `modURLSearchParams(config, keyFn)` (Demo 2):

- `keyFn(key, ctx)` builds the final URL key, e.g. `` (key, i) => `${key}-${i}` `` gives `t-1`, `r-1`, `t-3`.
  That allows many instances of the same component on one page, each with its own slice of the URL.
- `separateIndexedSearchParams(search, ctx)`: extracts only the keys governed by this config for that `ctx`.
- `useQueryParams(search, navigate, ctx)`: no local state, the URL is the state. `setParam` / `setParams`
  read the live `window.location.search`, compute the next query and call the injected `navigate`
  with `{ replace: true }`. `setParams` changes several keys in one navigation (one render).
- The demo shows the performance pattern: parent passes each child only its own slice of the query string,
  children are wrapped in `React.memo`, callbacks are stable (`useCallback`).

## 4. Target architecture

One framework-free core, two thin public flavours on top of it.

```
lib/core    pure TypeScript, no React, no DOM beyond URLSearchParams/history
   ^   ^
   |   +---- lib/react    hooks; same public API as today
   |
 vanilla pages load the transpiled core directly as native ESM
```

### 4.1 Core (`lib/core/`)

- `toolsURLSearchParams.ts`: moved as is, with its tests.
- `queryParams.ts`: the logic that is today duplicated inside the two hooks, as pure functions:
  - config types (`ParamDef`, inference of value types from `default`),
  - `separate(search, ctx)`: governed keys only (today `separateIndexedSearchParams`),
  - `decode(search, ctx) -> params`: defaults filled in,
  - `diff(search, ctx)`: only non-default values,
  - `apply(search, updates, ctx) -> URLSearchParams`: with default elision, foreign keys kept,
  - `extractSearchParams(input)`: URL / path / query string / `URLSearchParams` to `URLSearchParams`.
- `locationStore.ts`: the browser binding the vanilla flavour needs in place of React state:
  - reads `window.location.search`, writes with `history.replaceState`,
  - `getParams()`, `setParam()`, `setParams()`, `subscribe(listener)`, `destroy()`,
  - notifies on its own writes and on `popstate`.

### 4.2 React (`lib/react/`)

- `modURLSearchParams.ts` and `createUseQueryParams.ts`: public API unchanged
  (same names, same arguments, same return values), bodies delegate to the core.
- The router stays injected (`navigate` argument). The library itself does not import `react-router-dom`.

### 4.3 Rule for both flavours

Same config object, same URL format, same behaviour. A URL produced by a React demo must open
in the matching vanilla demo with the same state, and the other way round. The Playwright suite checks it.

### 4.4 `lib/` is a dedicated, library-only directory

- Every file that is part of the library lives in `queryparams/lib/`, and nothing else lives there:
  no demos, no tests, no build scripts, no configs, no demo CSS.
- Allowed content: library sources (`.ts`), their transpiled `.js` siblings (they are the
  vanilla flavour of the library), and `SKILL.md`.
- The directory must be self-contained: files in `lib/` import only from `lib/` and from `react`
  (React flavour only). No imports reaching outside (`../demo`, `../scripts`), no `react-router-dom`.
  Copying the directory into another project must be enough to use the library.
- Demos, tests and scripts import from `lib/`, never the other way round.

### 4.5 `lib/` is also a skill

- The repository owner will create `lib/SKILL.md`. All libraries in `lib/` are part of that skill,
  so the directory can be installed as a skill as it is.
- Audience of the skill is an AI agent: it has to explain how to use the library, ideally by example.
  Consequences for the design of `lib/`:
  - few files with clear names, one obvious entry point per flavour,
  - each public function documented at its definition (short comment + usage snippet),
  - the two canonical demos are the reference examples: the skill shows the config definition
    (`default`, `getParam`, `encode`, `decode`), the factory call, the use in a component
    (`useQueryParams(search, navigate, i)`, `setParam`, `setParams`) and the vanilla equivalent,
  - examples in the skill must be copies of code that is tested here (taken from the demos),
    so they cannot drift from the real API,
  - the skill tells the agent which files to copy for which flavour
    (vanilla: `core/*.js` or `core/*.ts`; React: `core/*.ts` + `react/*.ts`).
- Seed for its content: `params/skill.md` from the source project (section 2).

## 5. Repository layout

The Vite scaffold already sits in `queryparams/`; that folder is the single pnpm package.

```
/                                   repository root
  PLAN.md                           this file
  README.md                         what the library is, links to the published demos
  __linked.json, __linked/          links to source repositories (gitignored folder)
  .github/workflows/
    tests.yml                       unit + Playwright on push / PR
    pages.yml                       build and deploy the demo site from main
  queryparams/
    package.json, pnpm-lock.yaml
    vite.config.ts, tsconfig*.json, playwright.config.ts
    index.html                      homepage: links to the 4 demos, source, test report
    gcp-css.css                     local copy from the gcp-css skill
    lib/                            THE LIBRARY AND NOTHING ELSE, see section 4.4
      SKILL.md                      written by the repository owner, see section 4.5
      core/
        toolsURLSearchParams.ts     (+ generated toolsURLSearchParams.js)
        queryParams.ts              (+ generated queryParams.js)
        locationStore.ts            (+ generated locationStore.js)
      react/
        modURLSearchParams.ts
        createUseQueryParams.ts
    tests/
      toolsURLSearchParams.test.ts  unit tests live outside lib/
      queryParams.test.ts
    demo/
      vanilla/
        url-serialiser.html         <script type="module" src="./url-serialiser.js">
        url-serialiser.ts
        url-serialiser-mod.html
        url-serialiser-mod.ts
      react/
        url-serialiser.html         Vite entry
        url-serialiser.main.tsx
        UrlSerialiser.tsx
        url-serialiser-mod.html     Vite entry
        url-serialiser-mod.main.tsx
        ModURLSearchParamsComponent.tsx
    e2e/
      url-serialiser.e2e.ts
      url-serialiser-mod.e2e.ts
    scripts/
      transpile.ts                  esbuild, see section 6
```

The scaffold leftovers (`src/App.tsx`, `src/assets/*`, `public/icons.svg`, `package-lock.json`) are removed.

## 6. Build

### 6.1 Vanilla flavour: esbuild, file by file, no bundling

- Input: `lib/core/**/*.ts` and `demo/vanilla/**/*.ts` (tests are not in these directories).
- Output: a `.js` file **right next to each `.ts` file** (`queryParams.ts` -> `queryParams.js`), ES module format.
- No bundling: every file stays a separate module and the browser resolves the imports itself.
- Vanilla HTML pages load them with native ESM: `<script type="module" src="./url-serialiser.js">`.
  No bundler, no import map, no framework on these pages.
- Import specifiers: the sources import with the `.ts` extension (needed by `node --test` with type
  stripping and allowed by `allowImportingTsExtensions`). esbuild without bundling does not rewrite
  specifiers, so `scripts/transpile.ts` rewrites relative `./x.ts` to `./x.js` in the output.
- Core files must stay within erasable TypeScript syntax (`erasableSyntaxOnly` is already on).
- Scripts: `pnpm transpile` (once), `pnpm transpile:watch`.

### 6.2 React flavour: Vite

- Vite multi-page build. Entries: `index.html`, `demo/react/url-serialiser.html`,
  `demo/react/url-serialiser-mod.html`. `base: "./"` so the site works under `/queryParams/` on GitHub Pages.
- Each React demo is its own HTML page instead of a route of a single-page app. A single-page app with
  `BrowserRouter` breaks on GitHub Pages when a deep link is opened or refreshed (404), and these demos
  are all about shareable URLs. `HashRouter` is not an option: the state has to be in `location.search`.
- `react-router-dom` is still used inside each page (`BrowserRouter`, `useLocation`, `useNavigate`),
  so the demos keep showing the real integration: `useQueryParams(location.search, navigate, i)`.
- The StrictMode toggle from the source `main.tsx` is kept.

### 6.3 Site assembly

`pnpm build` = transpile + `vite build` + copy of the vanilla pages, their `.js` files, `lib/core/**/*.js`
and `gcp-css.css` into `dist/` **at the same relative paths as in the source tree**. Relative imports
therefore work the same locally and on GitHub Pages:

```
dist/
  index.html
  gcp-css.css
  lib/core/*.js
  demo/vanilla/*.html, *.js
  demo/react/*.html
  assets/*                          Vite bundles
```

### 6.4 Local development

- `pnpm dev`: `transpile:watch` + Vite dev server together. Vite serves the React pages with HMR and
  the vanilla pages as plain files.
- `pnpm preview`: serves the built `dist/`, exactly what GitHub Pages will serve.

## 7. Demos

Homepage `index.html` (gcp-css, plain HTML):

| Demo                   | React                               | Vanilla                               |
| ---------------------- | ----------------------------------- | ------------------------------------- |
| UrlSerialiser Demo     | `demo/react/url-serialiser.html`    | `demo/vanilla/url-serialiser.html`    |
| UrlSerialiser Mod Demo | `demo/react/url-serialiser-mod.html`| `demo/vanilla/url-serialiser-mod.html`|

Every demo page has: `off` (same page without query string), `up ..` (homepage), a link to the other
flavour of the same demo **carrying the current query string**, and `source` (GitHub link into this repository).

**UrlSerialiser Demo**: one form (text, radio group, multiple select, two checkboxes) bound to the URL
with full key names, next to a live dump of `params` and `diff`.

**UrlSerialiser Mod Demo**: a list of the same form repeated per index, short indexed keys
(`t-1`, `r-1`, `m-1`, `c1-1`, `c2-1`), "Add", "Delete #i", "Reconfigure #i" (several params in one
navigation), the `1, 3 example` preset link, and a dump of `params` and the instance's own query slice.

Vanilla versions are written by hand against `lib/core` (`locationStore`), with the same markup,
the same `data-testid`s and the same URL format as the React versions.

Things to fix while porting (present in the source today):

- `UrlSerialiser.tsx` is half migrated: text and radio call `setParam(...)` without pushing the result
  to the router, so the URL does not change; select and checkboxes do push it. All controls must update the URL.
- It reads unrelated `page` / `filter` params; drop them or keep them only as a "foreign keys survive" example.
- `source` links point to the `select-component` repository; point them here.
- Styles are injected from a `useEffect` with hand-written `.url-ser-*` rules; replace with gcp-css plus a small layout stylesheet.
- No `data-testid`s on the controls; add them.

## 8. Styling: gcp-css

- `gcp-css.css` is copied from the gcp-css skill into `queryparams/gcp-css.css` (one copy, never a remote URL),
  with the comment at its top saying where it is loaded and how to find its users.
- Vanilla pages and the homepage: `<link rel="stylesheet">`. React pages: `import` in the page entry.
- Forms use the gcp-css structure: `form.gcp-css`, `input-wrapper` (control, then label, `placeholder=" "`),
  `radio-wrapper`, `checkbox-wrapper`, primary and `secondary` buttons, `<a class="gcp-css">` for navigation.
- gcp-css has no component for `<select multiple>`; see open decision 11.4.
- Only layout (two columns, the dump panel) gets project CSS. No custom borders, focus rings or label positioning.

## 9. Tests

- **Unit** (`node --test`, no extra framework), in `tests/`, outside `lib/`: the existing
  `toolsURLSearchParams.test.ts` plus new tests for `queryParams.ts` (decode, default elision, foreign keys kept, `keyFn`, `extractSearchParams` inputs).
- **Playwright** (`@playwright/test`), run against the built site (`pnpm build` + `pnpm preview`), so the
  vanilla pages are tested exactly as shipped (native ESM, no dev-server transforms).
  - One spec per demo, executed for both flavours (parameterised by page URL): the flavours must behave the same.
  - Scenarios: open with a preset query and check the controls; change each control and check the URL;
    default value removes the key; foreign key survives; reload keeps the state;
    Mod: add / delete / reconfigure, instances do not affect each other;
    cross-flavour: URL produced in React opens with the same state in vanilla and back.
  - Homepage: all four links work.
- Scripts: `pnpm test` (unit), `pnpm e2e` (Playwright), `pnpm typecheck` (`tsc -b`), `pnpm lint`.

## 10. GitHub Actions

- `tests.yml` (push, pull request): pnpm install, typecheck, lint, unit tests, build,
  install Playwright browsers, e2e against `dist/`, upload the Playwright report as an artifact.
- `pages.yml` (push to `main`, manual run): same build, then `actions/upload-pages-artifact` +
  `actions/deploy-pages`. Published at `https://stopsopa.github.io/queryParams/`.
  Requires Pages source set to "GitHub Actions" in the repository settings (one manual step).
- Both workflows run with `working-directory: queryparams` and cache the pnpm store.

## 11. Open decisions

1. **Package location.** Keep the package in `queryparams/` (as scaffolded, assumed in this plan),
   or move everything to the repository root (shorter paths, simpler workflows)?
2. **Transpiled `.js` files in git.** Since `lib/` is a skill that gets copied into other projects,
   the plan now assumes `lib/core/*.js` **are committed** (the vanilla flavour must work without a build;
   CI fails if they are out of date with the `.ts`). `demo/vanilla/*.js` stay gitignored and are generated.
   Alternative: gitignore both and require a build step from whoever installs the skill.
3. **Two variants or one.** `createUseQueryParams` (Demo 1) and `modURLSearchParams` (Demo 2) overlap heavily.
   Plan assumes both public APIs are kept unchanged on top of the shared core. Alternative: Demo 1 becomes
   the simple case of the Mod API (no `keyFn`) and `createUseQueryParams` is retired.
4. **Multiple select under gcp-css.** Keep a native `<select multiple>` with minimal styling (closest to the
   original demo), or show the same `string[]` param as a checkbox group in a `checkbox-wrapper`?
5. **Distribution.** Publishing to npm (package name, entry points `.` and `./react`) is not part of this plan yet.
6. **Names.** `modURLSearchParams`, `separateIndexedSearchParams`, `UrlSerialiser` are kept as they are for now.

## 12. Implementation order

1. Switch the scaffold to pnpm, add `react-router-dom`, `esbuild`, `@playwright/test`; remove scaffold leftovers.
2. Move `toolsURLSearchParams.ts` into `lib/core/`, its tests into `tests/`; extract `lib/core/queryParams.ts` with unit tests.
3. Port `lib/react/*` onto the core; port both React demos as Vite pages with gcp-css.
4. `scripts/transpile.ts`, `locationStore.ts`, both vanilla demos.
5. Homepage, build / site assembly, `preview`.
6. Playwright specs for all four pages and the homepage.
7. GitHub Actions: `tests.yml`, `pages.yml`; README.
8. Owner writes `lib/SKILL.md`; examples in it are taken from the tested demos.
