# queryParams

Library for storing structured, typed data in the url query string.

- Demos: https://stopsopa.github.io/queryParams/
- The library: [`queryparams/`](queryparams) - how to use it: [`queryparams/SKILL.md`](queryparams/SKILL.md)
- Design of this repository: [`PLAN.md`](PLAN.md)

Two flavours, the same behaviour and the same url format:

|            | files                                   | how it is loaded                                             |
| ---------- | --------------------------------------- | ------------------------------------------------------------ |
| native JS  | `queryparams/core/*.js` (or `*.ts`)     | native ES modules straight in the browser, or any bundler    |
| React      | `queryparams/react/*.ts` + `core/*.ts`  | bundler (Vite ...), router is injected - no router dependency |

## The library directory

`queryparams/` contains the library and nothing else. It is the single source of truth: demos, tests
and the published site use the files from there, and it is also a skill for AI agents (`SKILL.md`),
so to use the library in another project copy this directory.

## Development

```sh
pnpm install
pnpm dev          # transpile (watch) + vite dev server
pnpm test         # unit tests (node --test)
pnpm build        # transpile + typecheck + vite build + assemble dist/
pnpm preview      # serve dist/ - exactly what is published
pnpm e2e          # playwright against dist/ (run pnpm build first)
pnpm lint
```

`queryparams/core/*.js` are generated from the `.ts` files next to them (`pnpm transpile`) and committed.
After changing anything in `queryparams/core/` run `pnpm transpile` and commit both files
(CI fails on `pnpm transpile:check` otherwise).
