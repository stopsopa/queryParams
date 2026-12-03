// github edit  : https://github.com/stopsopa/xx/edit/main/templates/xx.ts

// in order to run any xx command with custom export env var:
// (shopt -s expand_aliases; export ENVFILE=.env.ci; xx "docker up")

// 🚀 -
// ✅ -
// ⚙️  -
// 🗑️  -
// 🛑 -
// to call other xx commands from inside any xx command use:
//    shopt -s expand_aliases && source ~/.bashrc
// after that just do:
//   xx <command_name>
const S = "\\";
const GRAY = "\x1b[38;5;244m",
  BLACK = "\x1b[30m",
  RED = "\x1b[31m",
  GREEN = "\x1b[32m",
  YELLOW = "\x1b[33m",
  BLUE = "\x1b[34m",
  MAGENTA = "\x1b[35m",
  CYAN = "\x1b[36m",
  WHITE = "\x1b[37m",
  BOLD = "\x1b[1m",
  REVERSE = "\x1b[7m",
  RESET = "\x1b[0m";

const enter = `printf '\n${GREEN}Press Enter to continue (any other key exits)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ -n "$k" ]&&exit 0;`;

const esc = `printf '\n${GREEN}Press any key to continue (Esc to exit)...${RESET}\n';old=$(stty -g);stty -icanon -echo
IFS= read -r -n1 k 2>/dev/null||IFS= read -r k;stty "$old"
[ "$k" = "$(printf '\\033')" ]&&exit 0;`;

type Command = {
  // required. Shell script, written to xx_generated.sh and executed with /bin/bash
  command: string;
  // default: name of the command. Shown under the menu for the selected row
  description?: string;
  // default: false = run straight away
  // true = ask "Run command?" first (XX_CONFIRM=false skips the question)
  confirm?: boolean;
  // default: false = executed with /bin/bash as a separate process
  // true = sourced in the current shell (cd, export, source venv/bin/activate stay after it ends)
  source?: boolean;
  // default: 0. Lower goes first: negative = top, positive = bottom
  // commands with the same order stay in the order of this file
  order?: number;
};

type Commands = Record<string, Command>;

type Ctx = {
  // arguments given after the name of the command: xx <name> [args]
  args: string[];
  // directory xx was called in. The script of the command is executed there,
  // also when this file lives somewhere else (xx --config <path>, XX_CONFIG)
  cwd: string;
  // absolute path of this file
  configPath: string;
  // absolute path of the directory of this file, to reach files living next to it:
  //   command: `/bin/bash "${ctx.configDir}/xx/tool.sh" "\${@}"`
  configDir: string;
};

// Loads .env to the script of a command: every variable becomes exported, so node scripts started
// by the command (scripts/env.ts) see the same values. First lines of every command.
// Other file:  (shopt -s expand_aliases; export ENVFILE=.env.ci; xx test)
// List of variables: .env (committed to the repository, no secrets there)
const env = `export ENVFILE="\${ENVFILE:-.env}"
if [ ! -f "\${ENVFILE}" ]; then
  printf '\n${RED}file >%s< does not exist${RESET} (.env is committed to the repository: git checkout .env)\n\n' "\${ENVFILE}"
  exit 1
fi
set -a
source "\${ENVFILE}"
set +a
export NODE_OPTIONS=""`;

export default (setup: Commands, ctx: Ctx): Commands => {
  return {
    help: {
      command: `
set -e
${env}

cat <<EEE

  🐙 GitHub: $(git ls-remote --get-url origin | awk '{\$1=\$1};1' | tr -d '\\n' | sed -E 's/git@github\\.com:([^/]+)\\/(.+)\\.git/https:\\/\\/github.com\\/\\1\\/\\2/g')

  published demos (GitHub Pages):
    https://stopsopa.github.io/queryParams/

  local:
    xx dev      http://localhost:\${DEV_PORT}/               vite dev mode
    xx prod     http://localhost:\${PROD_PORT}\${PAGES_BASE_PATH}   static files from dist/, like GitHub Pages

  env vars: \${ENVFILE}  (every variable is described there)

  the library + skill:   queryparams/   (queryparams/SKILL.md)
  design of the project: PLAN.md

EEE
`,
      description: `links and notes about this project`,
    },
    [`dev`]: {
      command: `
set -e
${env}

# public/preprocessed.js (env vars for the browser) + demo/vanilla/env.js
node scripts/preprocess.ts

# .js files next to .ts (queryparams/core, demo/vanilla) for pages using native ESM
node scripts/transpile.ts

node scripts/transpile.ts --watch &
WATCH_PID="\${!}"
trap 'kill "\${WATCH_PID}" 2> /dev/null' EXIT

cat <<EEE

  ${GREEN}http://localhost:\${DEV_PORT}/${RESET}

EEE

# port: DEV_PORT, read in vite.config.ts
pnpm exec vite "\${@}"
`,
      description: `local server in vite dev mode + transpile watch on DEV_PORT  (extra arguments go to vite)`,
    },
    [`build`]: {
      command: `
set -e
${env}

# preprocess + transpile + typecheck + vite build + copy of queryparams/ and demo/vanilla to dist/
pnpm build

cat <<EEE

  ${GREEN}dist/ is ready${RESET} - serve it with: xx prod

EEE
`,
      description: `build entire site to dist/ (transpile, typecheck, vite build, assemble) - what GitHub Actions publish`,
    },
    [`prod`]: {
      command: `
set -e
${env}

pnpm build

# GitHub Pages serve this project from a subdirectory: https://stopsopa.github.io/queryParams/
# so serve dist/ the same way: plain static files (no vite, no SPA fallback) under PAGES_BASE_PATH
DIR="\${PAGES_BASE_PATH#/}"
DIR="\${DIR%/}"
ROOT="\$(mktemp -d)"
trap 'rm -rf "\${ROOT}"' EXIT
mkdir -p "\$(dirname "\${ROOT}/\${DIR}")"
ln -s "\$(pwd)/dist" "\${ROOT}/\${DIR}"

cat <<EEE

  ${GREEN}http://localhost:\${PROD_PORT}/\${DIR}/${RESET}

EEE

python3 -m http.server "\${PROD_PORT}" --bind 127.0.0.1 --directory "\${ROOT}"
`,
      description: `build + plain static server of dist/ on PROD_PORT under PAGES_BASE_PATH, like GitHub Pages`,
    },
    [`test`]: {
      command: `
set -e
${env}

# the same steps as .github/workflows/tests.yml
pnpm transpile:check
pnpm lint
pnpm test
pnpm build
pnpm e2e "\${@}"

cat <<EEE

  ${GREEN}🎉 All tests passed${RESET}

EEE
`,
      description: `everything CI runs: transpile check, lint, unit tests, build, playwright  (extra arguments go to playwright)`,
    },
    [`type`]: {
      command: `
set -e
${env}

# generated files needed by the typecheck (demo/vanilla/env.d.ts)
node scripts/preprocess.ts > /dev/null

# tsconfig.json -> tsconfig.app.json  (browser code: queryparams/, demo/)
#               -> tsconfig.node.json (node code: scripts/, tests/, e2e/, *.config.ts)
./node_modules/.bin/tsc -b "\${@}"

cat <<EEE

  ${GREEN}🎉 All valid!${RESET}

EEE
`,
      description: `typecheck entire TypeScript codebase: library, demos, scripts, tests, e2e, configs  (extra arguments go to tsc -b)`,
    },
    [`precompute url`]: {
      command: `
set -e
${env}

if [ -t 0 ]; then
  cat <<EEE

  Prints url of the LZ-String demo for code given on stdin, to put it in href of an example button:

    cat demo/snippets/fibonacci.python.txt | xx "<% name %>" --lang python
    cat demo/snippets/fibonacci.python.txt | xx "<% name %>" --lang python --url http://localhost:\${DEV_PORT}/demo/vanilla/lz-string.html

  Urls of the two example buttons of the demo right now:

EEE
  for LANGUAGE in typescript python; do
    printf '%s:\n%s\n\n' "\${LANGUAGE}" "\$(node scripts/precomputeUrl.ts --lang "\${LANGUAGE}" < "demo/snippets/fibonacci.\${LANGUAGE}.txt")"
  done
  exit 0
fi

node scripts/precomputeUrl.ts "\${@}"
`,
      description: `url of the LZ-String demo for code from stdin: cat file | xx "<% name %>" --lang python [--url <page>]. Without stdin: help + urls of the example buttons`,
    },
    [`style:check`]: {
      command: `
set -e
./node_modules/.bin/prettier --config prettier.config.ts --check .
      `,
      description: `prettier: fail if any file is not formatted`,
    },
    [`style:fix`]: {
      command: `
set -e

cat <<EEE

./node_modules/.bin/prettier --config prettier.config.ts --write .

EEE
./node_modules/.bin/prettier --config prettier.config.ts --write .
`,
      description: `prettier: format all files in place`,
    },
    [`style:list`]: {
      command: `
set -e
./node_modules/.bin/prettier --config prettier.config.ts --list-different .
`,
      description: `prettier: list files which are not formatted`,
    },
    ...setup,
  };
};
