# queryParams: design of this repository

Home base for a JavaScript library that stores structured, typed data in the URL query string.
Repository: `git@github.com:stopsopa/queryParams.git`. Published demos: `https://stopsopa.github.io/queryParams/`.

This file is the single place where the design of this project is collected. Update it when a decision changes.

Status: **implemented** (sections 1-10 describe what is in the repository). Remaining manual steps and
open decisions: section 11.

## 1. Goal

- The library used to live inside the demo app of another repository
  (`select-component/vite-project/src/pages/`), so it could not be reused or refactored cleanly.
- This repository is its home: library source, demos, tests and the published demo site.
- Two flavours of the same library:
  - **TypeScript / native JS**: framework-free. Transpiled to plain JS it is loaded directly in a browser
    as native ES modules, or imported through a bundler.
  - **React**: the same behaviour exposed as hooks.
- Two canonical demos, each in both flavours (4 demo pages), linked from one homepage.
- Demos are built and published by GitHub Actions (GitHub Pages).
- Playwright tests cover the demos.
- Tooling: pnpm, Vite, esbuild for the native JS transpile, gcp-css for styling.

## 2. Central rule: `queryparams/` is the library, the skill and the source of truth

`queryparams/` in the root of the repository:

- contains **every file that is part of the library and nothing else**: no demos, no tests, no build
  scripts, no configs, no CSS;
- is a **skill**: `queryparams/SKILL.md` + the library files. The directory name equals the skill name,
  so it can be installed as a skill by copying it. `.agents/skills/queryparams` is a relative symlink
  to it, so agents working in this repository find the skill too;
- is the **single source of truth**: demos, unit tests, the Vite build and the published site all use
  the files from this directory. There is no second copy of the library anywhere in the repository
  (`dist/` is a build output);
- is **self-contained**: its files import only each other and `react` (React flavour). No imports
  reaching outside, no router library. Copying the directory into another project is enough to use it;
- demos, tests and scripts import from `queryparams/`, never the other way round.

Because of this the pnpm package (Vite, configs, demos, tests) lives in the repository root and
`queryparams/` is one of its directories. That makes the same files reachable from everywhere with plain
relative paths:

| Consumer                   | How it reaches the library                                                  |
| -------------------------- | --------------------------------------------------------------------------- |
| React demos (Vite)         | `import ... from "../../queryparams/react/useQueryParams.ts"`               |
| native JS demos (browser)  | `import ... from "../../queryparams/core/queryParams.js"` (native ESM)      |
| unit tests (`node --test`) | `import ... from "../queryparams/core/queryParams.ts"`                      |
| published site             | `dist/queryparams/` is a 1:1 copy, same relative paths as in the repository |

### 2.1 Content of `queryparams/`

```
queryparams/
  SKILL.md                      how to use the library, for AI agents, by example
  core/                         framework-free, no React, no DOM beyond URLSearchParams / history
    queryParams.ts              pure logic: config -> urlKey(s), separate, decode, diff, apply; extractSearchParams
    locationStore.ts            browser binding: store (get / set / subscribe / remove), navigate, notify, onLocationChange
    *.js                        the two files above transpiled by esbuild - GENERATED and COMMITTED
    *.d.ts                      types of the .js files (TypeScript compiler) - GENERATED and COMMITTED
  react/
    useQueryParams.ts           the React hook: subscribes a component to the url (useSyncExternalStore over the store)
```

- `core/*.js` are committed on purpose: they are the native JS flavour of the library and a copied skill
  must work in a browser without a build step. CI fails when they are out of date (`pnpm transpile:check`).
- Both React files are thin wrappers over `core/queryParams.ts`; their public API is the same as in the
  source project (same names, arguments, return values).

### 2.2 `SKILL.md`

- Audience: an AI agent. It explains by example: which files to copy for which kind of project,
  the config (`default`, `key`, `encode`, `decode`), native JS usage, both React hooks, the pattern
  for many instances of one component, core functions with inputs and outputs, and a "do not" list.
- Its examples follow the tested demos and were typechecked / executed when written. When the API
  changes, update `SKILL.md` in the same change. If `SKILL.md` and the code disagree, the code wins.

## 3. Where the code came from

Source project: `__linked/STOPSOPA__select-component/vite-project/` (`__linked/` is a gitignored symlink
folder, restored with `ai linkrepo restore __linked.json`). The two canonical demos are the last two
links of its `src/App.tsx`.

| Source file (under `src/pages/`)         | Here                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `UrlSerialiser.tsx`                      | `demo/react/UrlSerialiser.tsx` + `demo/vanilla/url-serialiser.{html,ts}`         |
| `params/ModURLSearchParamsComponent.tsx` | `demo/react/UrlSerialiserMod.tsx` + `demo/vanilla/url-serialiser-mod.{html,ts}`  |
| `createUseQueryParams.tsx`               | replaced by `queryparams/react/useQueryParams.ts` (see section 4)                |
| `params/modURLSearchParams.ts`           | replaced by `queryparams/react/useQueryParams.ts` (see section 4)                |
| `params/toolsURLSearchParams.ts`         | `extras/toolsURLSearchParams.ts` (not used by the library, outside of the skill) |
| `params/toolsURLSearchParams.test.ts`    | `tests/toolsURLSearchParams.test.ts`                                             |
| `params/skill.md`                        | seed for `queryparams/SKILL.md`                                                  |

Not ported, because the two canonical demos do not use them: `createUrlObject.tsx` (`queryApply`),
`useUrlGet.ts` (per-key hook with serializers), `namesSource.ts`.

## 4. Behaviour of the library

A config describes every value kept in the URL:

```ts
{
  text:      { default: "",    key: "t",  encode: (v) => v, decode: (v) => v },
  checkboxA: { default: false, key: "c1", encode: (v) => (v ? "1" : "0"), decode: (v) => v === "1" },
}
```

- `default`: value used when the key is absent from the URL. Its type is the type of the param.
- `encode` / `decode`: value to string and back.
- `key`: the key used in the URL (optional in core: falls back to the name of the param).
- **Default elision**: a value which encodes to the same string as its default is removed from the URL.
- **A broken URL never breaks the page**: a `decode` which throws gives the default of that param.
- **Config mistakes fail fast**: two params with the same URL key throw when the config is created.
- **One state = one URL**: governed keys are always written in the order of the config (not in the
  order in which they were set); they stay together at the place of the first of them.
- **Back button per param**: writes replace the current history entry by default; a param defined with
  `history: "push"` adds one (demos: the radio group of UrlSerialiser, the language of LZ-String).
- **`fastChanging: true` per param**: browsers limit how often the url may change (Safari: 100 times in
  10 seconds, then it refuses). The library catches the refusal. For a param defined with
  `fastChanging: true` the refused change is kept (one url waiting to be written, in
  `core/locationStore.ts`), everything reads the state from it, and it is written by a retry once a
  second. Adaptive: nothing is different until a browser refuses, so Chromium is not affected. A waiting
  value is dropped, not written, when the address bar is changed by anything else (back / forward, a
  router; checked on the events and again right before writing) or when the store is not used any more
  (component unmounted). Other params: a refused change is lost, `onWriteRefused()` reports it.
- **Foreign keys are left untouched**: only keys governed by the config are read or written.
- **Key function**: `(key, ctx) => string` builds the final URL key, e.g. `` (key, i) => `${key}-${i}` ``
  gives `t-1`, `c1-1`, `t-3`. Many instances of one component, each with its own slice of the URL.
- `null` as a value resets a param to its default.
- **Short urls by convention**: shortest possible keys (`key: "t"`, one or two characters) and short
  readable values (`1` / `0`, comma separated lists; `JSON.stringify` only when really needed - it is shown
  as a commented alternative in the demos). Recommended in `SKILL.md` and applied in all four demos.
- **Readable urls, automatically**: `:` `,` `/` are written as they are (`?p=https://a/b,c:d` instead of
  `%3A` `%2C` `%2F`); reading back gives the same values. The user of the library does not call anything
  for it: every `URLSearchParams` the library returns is a `ReadableURLSearchParams` (subclass with
  `toString()` doing the restore, `core/queryParams.ts`), and the library writes the url itself wherever
  it can. `stringifySearchParams()` stays
  exported for a plain `URLSearchParams` created by hand. The why, with a console example, is in the
  comment above that function.
- **Short urls by convention**: shortest possible keys (`key: "t"`, one or two characters) and short
  readable values (`1` / `0`, comma separated lists; `JSON.stringify` only when really needed - it is shown
  as a commented alternative in the demos). Recommended in `SKILL.md` and applied in all four demos.

Flavours on top of the same core:

| API                                             | Where is the state                         | Who writes the URL                 |
| ----------------------------------------------- | ------------------------------------------ | ---------------------------------- |
| `core`: `createQueryParams(config, keyFn?)`     | nowhere, pure functions                    | caller                             |
| `core`: `createLocationStore(qp, ctx?)`         | the URL                                    | the store (`history.replaceState`) |
| `react`: `createUseQueryParams(config, keyFn?)` | the URL (the hook subscribes to the store) | the store                          |

### React: one hook, no second copy of the state

The source project had two hooks (`modURLSearchParams`: derived from a `search` prop and an injected
`navigate`; `createUseQueryParams`: local `useState` copy of the url). Both are replaced by one,
`react/useQueryParams.ts`:

- `createUseQueryParams(config, keyFn?)` returns `useQueryParams(ctx?)`, which does
  `useSyncExternalStore(store.subscribe, store.getParams)` over a `locationStore`. The only state is the url.
- Consequences: no router dependency and nothing passed in (`location`, `navigate`); a component
  rerenders only when its own keys change, so the `React.memo` + "pass each child its slice" pattern is
  not needed; writes always start from the current url, so consecutive `setParam` calls accumulate and
  foreign changes are never erased (both were measured bugs of the hook with the local copy).
- What made it possible, in the core: `decode` returns the same value while the raw string is the same,
  the store returns the same `params` object until its keys change (required by
  `useSyncExternalStore`), the store listens lazily (creating it in render has no side effects), and
  `onLocationChange` also uses the Navigation API so url changes made by a router are noticed
  (`notify()` for browsers without it).
- Dropped on purpose: the "don't write, only return the next `URLSearchParams`" mode. It is the reason
  a copy of the state was needed. `qp.apply()` covers building a url without writing it.
- The place where the query string lives is replaceable (`location` in the options of the factory,
  type `QueryLocation`): the address bar by default (`browserLocation`), `createHashLocation()` for hash
  routers, `createMemoryLocation()` for tests, server rendering and query strings which are not the page's own.

Rule for both flavours: same config, same URL format, same behaviour. A URL produced by a React demo
opens in the matching native JS demo with the same state and the other way round (covered by Playwright).

## 5. Repository layout

```
/
  PLAN.md                           this file
  README.md
  queryparams/                      THE LIBRARY + SKILL.md, see section 2
  .agents/skills/queryparams        symlink -> ../../queryparams
  index.html                        homepage: links to the 4 demos (Vite entry)
  gcp-css.css                       local copy from the gcp-css skill
  demo/
    demo.css                        layout of the demos and the homepage
    vanilla/
      url-serialiser.html           <script type="module" src="./url-serialiser.js">
      url-serialiser.ts             (.js next to it is generated, gitignored)
      url-serialiser-mod.html
      url-serialiser-mod.ts
    react/
      mount.tsx                     shared bootstrap: css, StrictMode toggle (no router)
      url-serialiser.html           Vite entry
      url-serialiser.main.tsx
      UrlSerialiser.tsx
      url-serialiser-mod.html       Vite entry
      url-serialiser-mod.main.tsx
      UrlSerialiserMod.tsx
  tests/                            unit tests (node --test)
    queryParams.test.ts
    toolsURLSearchParams.test.ts
  e2e/                              Playwright
    lib.ts, home.e2e.ts, url-serialiser.e2e.ts, url-serialiser-mod.e2e.ts
  scripts/
    transpile.ts                    esbuild, section 6.1
    assemble.ts                     copies non-Vite files to dist/, section 6.3
    env.ts                          loads .env for node scripts and configs, section 6.5
    preprocess.ts                   env vars for the browser (envprocessor), section 6.5
    precomputeUrl.ts                url of the LZ-String demo for code from stdin, section 7
  .env                              all env vars with description, committed (no secrets)
  .github/workflows/tests.yml, pages.yml
  xx.ts                             menu of project commands: server, build, prod, test (section 6.4)
  package.json, pnpm-lock.yaml, pnpm-workspace.yaml
  vite.config.ts, tsconfig*.json, eslint.config.js, playwright.config.ts
  public/favicon.svg
  __linked.json, __linked/          links to source repositories (gitignored folder)
```

## 6. Build

### 6.1 Native JS flavour: esbuild, file by file, no bundling (`scripts/transpile.ts`)

- Input: `queryparams/core/*.ts` and `demo/vanilla/*.ts`.
- Output: a `.js` file **right next to each `.ts` file**, ES module format, with a "GENERATED" header.
- No bundling: every file stays a separate module and the browser resolves the imports itself.
- HTML pages load them with native ESM: `<script type="module" src="./url-serialiser.js">`.
  No bundler, no import map, no framework on these pages.
- Import specifiers: sources import with the `.ts` extension (needed by `node --test` type stripping,
  allowed by `allowImportingTsExtensions`). esbuild without bundling does not rewrite specifiers,
  so the script rewrites relative `./x.ts` to `./x.js` in the output.
- Core files stay within erasable TypeScript syntax (`erasableSyntaxOnly`).
- For `queryparams/core` the same script also generates `x.d.ts` next to `x.js` (TypeScript compiler,
  in memory), so a project using the `.js` files gets the types. `tests/declarations.test.ts` typechecks
  a JavaScript file against only the `.js` + `.d.ts` files.
- `pnpm transpile` (once), `pnpm transpile:watch`, `pnpm transpile:check` (CI: fail if stale).
- In git: `queryparams/core/*.js` committed, `demo/vanilla/*.js` gitignored.

### 6.2 React flavour: Vite

- Multi-page build. Entries: `index.html`, `demo/react/url-serialiser.html`,
  `demo/react/url-serialiser-mod.html`. `base: "./"` so the site works under `/queryParams/` on GitHub Pages.
- Each React demo is its own HTML page instead of a route of a single-page app. A single-page app with
  `BrowserRouter` breaks on GitHub Pages when a deep link is opened or refreshed (404), and these demos
  are all about shareable URLs. `HashRouter` is not an option: the state has to be in `location.search`.
- No router in the demos: the hook subscribes components to the url on its own.
- StrictMode toggle from the source project is kept (`?strict`, `enableStrictMode()`).

### 6.3 Site assembly (`scripts/assemble.ts`)

`pnpm build` = transpile + `tsc -b` + `vite build` + assemble. Assemble copies to `dist/`, as they are
and **at the same relative paths as in the repository**: `queryparams/` (whole directory),
`demo/vanilla/*.html` + `*.js`, `gcp-css.css`, `demo/demo.css`.

```
dist/
  index.html, favicon.svg, gcp-css.css
  assets/*                          Vite bundles (React demos, homepage css)
  demo/demo.css
  demo/react/*.html
  demo/vanilla/*.html, *.js
  queryparams/**                    the library as it is, SKILL.md included
```

### 6.4 Local development

- `pnpm dev`: transpile watch + Vite dev server. React pages with HMR, native JS pages served as files.
- `pnpm preview`: serves the built `dist/` on port 4173, exactly what GitHub Pages serves.
- `xx.ts` ([xx](https://github.com/stopsopa/xx) menu) wraps the above:
  - `xx dev`: transpile watch + Vite dev server on port 5173.
  - `xx build`: `pnpm build`.
  - `xx prod`: build, then a plain static file server (python `http.server`, no Vite, no SPA fallback)
    serving `dist/` under `http://localhost:4174/queryParams/`, the same subdirectory as on GitHub Pages.
  - `xx test`: the same steps as `tests.yml`.

### 6.5 Environment variables: `.env` + envprocessor

- `.env` is the single place for configuration and it is **committed**: there are no secrets in it
  (ports, paths, public urls), every variable is described there, CI uses it as it is. There is no
  `.env.example`. Local variants (`.env.*`) are gitignored and selected with `ENVFILE=.env.ci`.
  If a secret is ever needed, it must not go to the committed `.env`.
- Variables: `PROJECT_NAME`, `DEV_PORT` (Vite dev), `PREVIEW_PORT` (Vite preview, Playwright),
  `PROD_PORT` and `PAGES_BASE_PATH` (`xx prod`), `PUBLIC_GITHUB_URL`, `PUBLIC_GITHUB_BRANCH` ("source"
  links in the demos), `EXPOSE_EXTRA_ENV_VARIABLES` (mask of what the browser may see).
- Three readers, one file, the same values:

  | Reader                                                         | How                                                                                                                                                                                                    |
  | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `xx.ts` commands (bash)                                        | the `env` snippet at the top of `xx.ts`: checks the file, `set -a; source` - variables are exported to everything the command starts                                                                   |
  | node: `vite.config.ts`, `playwright.config.ts`, `scripts/*.ts` | `import "./scripts/env.ts"` (`process.loadEnvFile`, values already in the environment win), then getters from `envprocessor` (`getIntegerThrow("DEV_PORT")`), never raw `process.env.X`                |
  | browser (demos)                                                | [envprocessor](https://github.com/stopsopa/envprocessor): `scripts/preprocess.ts` writes `public/preprocessed.js` (`window.process.env`) with only the variables matching `EXPOSE_EXTRA_ENV_VARIABLES` |

- Browser side:
  - pages load `<script src="../../preprocessed.js">` before their code (Vite serves `public/` from the
    root in dev and copies it to `dist/`; `vite-ignore` on the tag because it is not bundled);
  - React (bundled): `import { getThrow } from "envprocessor"`;
  - native JS (no bundler, bare specifier does not resolve): `scripts/preprocess.ts` copies the library
    to `demo/vanilla/env.js` (+ `env.d.ts`), pages `import { getThrow } from "./env.js"`;
  - used in `demo/react/githubSourceUrl.ts` and `demo/vanilla/githubSourceUrl.ts`.
- Generated and gitignored: `public/preprocessed.js`, `demo/vanilla/env.js`, `demo/vanilla/env.d.ts`.
  `pnpm preprocess` runs as the first step of `dev`, `build`, `typecheck` and `lint`.
- To expose a new variable: add it to `.env`, make the mask match its name
  (prefix `PUBLIC_` is already matched), restart `xx dev`. Everything matched is public.
- `queryparams/` (the library) does not use env vars and does not depend on envprocessor.

## 7. Demos

Homepage `index.html`:

| Demo                   | React                                | Native JS                              |
| ---------------------- | ------------------------------------ | -------------------------------------- |
| UrlSerialiser Demo     | `demo/react/url-serialiser.html`     | `demo/vanilla/url-serialiser.html`     |
| UrlSerialiser Mod Demo | `demo/react/url-serialiser-mod.html` | `demo/vanilla/url-serialiser-mod.html` |

Every demo page has, in this order: the url bar (current url + copy), three presets as primary (blue) buttons - `reset` (same page
without query string), `example A` (every field set, text = `https://github.com/a/b,c:d` to show the
readable url) and `example B` (every field set the other way) - then `up ..` (homepage), a link to the
other flavour of the same demo carrying the current query string, and `source`.

- **UrlSerialiser Demo**: one form (text, radio group, multiple choice, two checkboxes) bound to the URL
  with short keys (`t`, `r`, `m`, `c1`, `c2`), dump of `params` and `diff`.
  React: `useQueryParams()`. Native JS: `createQueryParams` + `createLocationStore`.
- **UrlSerialiser Mod Demo**: the same form repeated per index with short indexed keys
  (`t-1`, `r-1`, `m-1`, `c1-1`, `c2-1`), "Add component", "Delete #i",
  dump of `params` and the instance's own query slice.
  React: `useQueryParams(i)` in every child, which rerenders only for its own keys. Native JS: one `createLocationStore(qp, i)` per instance.

- **LZ-String Demo** (`demo/*/lz-string.html`): a lot of data in one param. Code editor
  (`<ace-editor>` web component) whose content is stored in the url compressed with
  [lz-string](https://www.npmjs.com/package/lz-string) (`?c=...`), next to a plain readable param for the
  language of the editor (`?l=python`), and numbers comparing the compressed and not compressed length.
  - Config shared by both flavours and by node: `demo/vanilla/lzConfig.ts` (the lz-string library is passed
    in as an argument: React bundles it from `node_modules`, the native JS page loads it from a cdn as a global).
  - Presets: `reset`, `fibonacci in TypeScript`, `fibonacci in Python`. Their `href` is precomputed from
    `demo/snippets/fibonacci.*.txt` with `scripts/precomputeUrl.ts` (code on stdin, `--lang`, optional `--url`;
    also `xx "precompute url"`). A Playwright test fails when the hrefs and the snippets drift apart.

- **History limit demo** (`demo/*/history-limit.html`): shows the limit of Safari (100 changes of the url in
  10 seconds) and the fix. Three tabs: the explanation (two `<alert-box>`); the demo with params defined as
  usual; the same demo with `fastChanging: true`. Each demo has an automatic test (calls `setParam` N times a
  second until the browser refuses, measures when it accepts again), an auto-growing textarea to type into,
  and nested tabs with the numbers (typed / in the field / in the state / in the address bar / refused) and
  the declaration (the code of that demo). Meant to be opened in Safari by a human.
  Shared logic: `demo/vanilla/historyLimit.ts`; textarea: `demo/vanilla/textareaResize.ts` (copied from a skill).
- **Null and reset demo** (`demo/*/null-reset.html`): `null` given to a setter means "back to the default",
  so `null` can't be chosen as a value. Three tabs with the same "Priority" filter: the problem, the
  solution with a value of its own, the solution with `null` as the default; a box under each says whether
  the state is what was chosen. One row of four tabs (the explanation, then the three
  steps), the open one kept in the url (`?tab=2`) with `history: "push"`.
  Tabs: [vanilla-tabs](https://github.com/stopsopa/tabs) copied to `demo/tabs/` (css + esm js for the native JS
  page, `Tabs.tsx` for React). Shared config and texts: `demo/vanilla/nullReset.ts`.

Both pages explain themselves on the top with two `<alert-box>` elements (web component from a cdn): the
problem, and the steps to follow.

All dumps of the state in the demos are read only `<ace-editor lang="json">` (web component from a cdn,
loaded in the `<head>` of every demo page); only the url bar at the top is a `<pre>` (it wraps long urls, no scrollbar).

Both flavours of a demo have the same markup, the same `data-testid`s and the same URL format.

Changes made while porting:

- `UrlSerialiser.tsx` was half migrated (text and radio did not write to the URL). All controls write now.
- The unrelated `page` / `filter` reads were dropped; the `example` preset carries a `foreign=stays` key instead.
- Styles injected from `useEffect` were replaced with gcp-css + `demo/demo.css`.
- `<select multiple>` became a checkbox group (same `string[]` param): gcp-css has no multiple-select component.
- `extractSearchParams` treated bare `a=b&c=d` as a path and returned nothing; fixed and unit tested.
- Known, kept from the original: in the Mod demo the list of instances is derived from the keys in the URL,
  so an instance whose values are all at default has no keys and disappears.

## 8. Styling: gcp-css

- `gcp-css.css` in the repository root is the single copy (from the gcp-css skill, never a remote URL).
  The comment at its top says where it is loaded and how to find its users.
- Native JS pages and the homepage: `<link rel="stylesheet">`. React pages: `import` in `demo/react/mount.tsx`.
- Forms use the gcp-css structure: `form.gcp-css`, `input-wrapper` (control, then label, `placeholder=" "`),
  `radio-wrapper`, `checkbox-wrapper`, primary and `secondary` buttons, `<a class="gcp-css">` for navigation.
- Only layout gets project CSS (`demo/demo.css`). No custom borders, focus rings or label positioning.

## 9. Tests

- **Unit** (`pnpm test`, `node --test`, in `tests/`): the core, the store, the hook rendered on the server, and the helpers kept in `extras/`
  (`extractSearchParams` inputs, decode, diff, separate, default elision, `null` / `undefined`,
  foreign keys, key function).
- **Playwright** (`pnpm e2e`, in `e2e/`), against the built site (`pnpm build` first, the config starts
  `pnpm preview`), so native JS pages are tested exactly as shipped.
  - One spec per demo, executed for both flavours. Scenarios: defaults, state restored from the URL,
    every control writes to the URL, default removes the key, foreign key survives, `setParams`, reload,
    Mod: add / delete and isolation of instances, cross-flavour (URL from one flavour opens
    with the same state in the other).
  - Homepage: all four links work; the library files are served from `queryparams/`.
- `pnpm typecheck` (`tsc -b`), `pnpm lint`.

## 10. GitHub Actions

- `tests.yml` (pull requests, pushes to branches other than `main`, reusable): install, `transpile:check`,
  lint, unit tests, build, Playwright against `dist/`, upload of the Playwright report.
- `pages.yml` (push to `main`, manual run): runs `tests.yml`, then builds and deploys `dist/` with
  `actions/upload-pages-artifact` + `actions/deploy-pages`.

## 11. Remaining steps and open decisions

1. **Manual, once**: repository Settings -> Pages -> Source: "GitHub Actions".
2. **Distribution.** Publishing to npm (package name, entry points) is not designed yet. Today the
   library is distributed by copying `queryparams/` (as a skill or as files).
3. **Not ported.** `useUrlGet.ts` and `createUrlObject.tsx` from the source project (section 3).
