# queryParams

Library for storing structured, typed data in the url query string.

- Demos: https://stopsopa.github.io/queryParams/
- The library: [`queryparams/`](queryparams) - how to use it: [`queryparams/SKILL.md`](queryparams/SKILL.md)
- Design of this repository: [`PLAN.md`](PLAN.md)

## Install as a skill

The library is distributed as a skill for AI agents ([`queryparams/`](queryparams): `SKILL.md` + the library files).

Locally, only for the current project (run in the root of that project):

```sh
npx skills add stopsopa/queryParams -a claude-code universal -y
```

Globally, for all projects of the current user:

```sh
npx skills add stopsopa/queryParams -a claude-code universal -y -g
```

- `-a claude-code universal`: agents to install for (Claude Code and the universal `.agents/skills` location)
- `-y`: no questions
- `-g`: global (home directory) instead of the current project

Then ask the agent to keep some state in the url: it copies the files it needs from the skill into the project.

## Flavours

Two flavours, the same behaviour and the same url format:

|           | files                                  | how it is loaded                                                     |
| --------- | -------------------------------------- | -------------------------------------------------------------------- |
| native JS | `queryparams/core/*.js` (or `*.ts`)    | native ES modules straight in the browser, or any bundler            |
| React     | `queryparams/react/*.ts` + `core/*.ts` | bundler (Vite ...), no router needed: the hook subscribes to the url |

## The library directory

[`queryparams/`](queryparams) contains the library and nothing else. It is the single source of truth: demos, tests
and the published site use the files from there, and it is also a skill for AI agents (`SKILL.md`),
so to use the library in another project copy this directory.

## Development

Through the [xx](https://github.com/stopsopa/xx) menu (`xx.ts`):

```sh
xx dev            # vite dev mode + transpile watch         http://localhost:5173/   (ports: .env)
xx build          # build entire site to dist/
xx prod           # build + plain static server of dist/    http://localhost:4174/queryParams/  (like GitHub Pages)
xx "precompute url"   # url of the LZ-String demo for code from stdin (href of its example buttons)
xx type           # typecheck entire TypeScript codebase
xx test           # everything CI runs: transpile check, lint, unit tests, build, playwright
```

Or directly:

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
