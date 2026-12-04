import { isWaitingToWrite, onWriteRefused } from "../../queryparams/core/locationStore.ts";

/**
 * Shared part of the "History limit demo" (both flavours): the config, the numbers shown on the
 * page and the automatic test. No framework here.
 *
 * The same demo twice, in two tabs of the page:
 *   normal   params as usual                    -> a change refused by the browser is lost
 *   fast     params with fastChanging: true     -> a refused change is kept and written later
 */

export type Mode = "normal" | "fast";

export const modes: Mode[] = ["normal", "fast"];

export const historyLimitConfig = {
  // which tab of the page is open: 0 = the explanation, 1 = the demo, 2 = the demo with fastChanging.
  // history: "push" - the back button of the browser returns to the previous tab
  tab: {
    default: 0,
    key: "tab",
    history: "push" as const,
    encode: (value: number) => String(value),
    decode: (value: string) => (value === "1" || value === "2" ? Number(value) : 0),
  },

  // which tab next to the form is open, in both demos: 0 = numbers, 1 = declaration.
  // In the url, so the link to the other flavour of the page opens the same one.
  view: {
    default: 0,
    key: "v",
    encode: (value: number) => String(value),
    decode: (value: string) => (value === "1" ? 1 : 0),
  },

  // ── tab 2: as usual ──
  // the textarea: every keystroke is one change of the url
  text: { default: "", key: "t", encode: (value: string) => value, decode: (value: string) => value },
  // written by the automatic test: 1, 2, 3 ...
  counter: { default: 0, key: "n", encode: (value: number) => String(value), decode: (value: string) => Number(value) },

  // ── tab 3: the same two params with fastChanging: true ──
  fastText: {
    default: "",
    key: "f",
    fastChanging: true,
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  fastCounter: {
    default: 0,
    key: "m",
    fastChanging: true,
    encode: (value: number) => String(value),
    decode: (value: string) => Number(value),
  },
};

/** names of the params and their keys in the url, per mode */
export const paramsOf = {
  normal: { text: "text", counter: "counter", textKey: "t", counterKey: "n" },
  fast: { text: "fastText", counter: "fastCounter", textKey: "f", counterKey: "m" },
} as const;

export const ratesPerSecond = [5, 9, 12, 20, 50, 100] as const;

export const defaultRate = 20;

type Auto = {
  running: boolean;
  perSecond: number;
  writes: number;
  /** number of the first write refused by the browser, null = not yet */
  refusedAtWrite: number | null;
  refusedAfterSeconds: number | null;
  /** seconds from the first refusal to the first write accepted again */
  acceptedAgainAfterSeconds: number | null;
  note: string;
};

export type Stats = {
  /** how many times the browser refused to change the url since the page was loaded */
  refused: number;
  /** message of the last error thrown by the browser */
  lastError: string;
  /** "input" events of the textarea = characters typed (or deleted), per mode */
  typed: Record<Mode, number>;
  auto: Record<Mode, Auto>;
  /** changes twice a second, so the page also shows what happens without any event (the url written later) */
  tick: number;
};

const initialAuto = (): Auto => ({
  running: false,
  perSecond: defaultRate,
  writes: 0,
  refusedAtWrite: null,
  refusedAfterSeconds: null,
  acceptedAgainAfterSeconds: null,
  note: "not started",
});

let stats: Stats = {
  refused: 0,
  lastError: "",
  typed: { normal: 0, fast: 0 },
  auto: { normal: initialAuto(), fast: initialAuto() },
  tick: 0,
};

const listeners = new Set<() => void>();

function update(change: (current: Stats) => Stats) {
  stats = change(stats);
  listeners.forEach((listener) => listener());
}

const updateAuto = (mode: Mode, change: (current: Auto) => Auto) =>
  update((current) => ({ ...current, auto: { ...current.auto, [mode]: change(current.auto[mode]) } }));

/** the numbers as a tiny store: subscribe + get (React: useSyncExternalStore) */
export const statsStore = {
  get: () => stats,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// the library catches the error of the browser and tells us here
onWriteRefused((error) =>
  update((current) => ({ ...current, refused: current.refused + 1, lastError: String(error) })),
);

setInterval(() => update((current) => ({ ...current, tick: current.tick + 1 })), 500);

/** call for every "input" event of a textarea */
export function countTyped(mode: Mode) {
  update((current) => ({ ...current, typed: { ...current.typed, [mode]: current.typed[mode] + 1 } }));
}

const seconds = (from: number) => Math.round((Date.now() - from) / 100) / 10;

let timer: ReturnType<typeof setInterval> | null = null;
let runningMode: Mode | null = null;

export function stopAutoTest(note = "stopped") {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (runningMode) {
    updateAuto(runningMode, (auto) => ({ ...auto, running: false, note }));
    runningMode = null;
  }
}

/**
 * Calls write(1), write(2) ... "perSecond" times a second - write is setParam() of the library, which
 * changes the url - until the browser refuses, then keeps trying 4 times a second until a change is
 * accepted again, and stops. Gives up after 30 seconds without a refusal.
 */
export function startAutoTest(mode: Mode, perSecond: number, write: (n: number) => void) {
  stopAutoTest();

  const started = Date.now();
  let refusedAt = 0;
  let n = 0;

  runningMode = mode;
  updateAuto(mode, () => ({
    ...initialAuto(),
    running: true,
    perSecond,
    note: `calling setParam() ${perSecond} times a second ...`,
  }));

  /** true = this change was refused by the browser */
  const attempt = () => {
    const before = stats.refused;
    n += 1;
    write(n);
    updateAuto(mode, (auto) => ({ ...auto, writes: n }));
    return stats.refused > before;
  };

  const waitForRecovery = () => {
    timer = setInterval(() => {
      // with fastChanging nothing is tried while the library waits, so "accepted" = not waiting any more
      if (!attempt() && !isWaitingToWrite()) {
        const acceptedAgainAfterSeconds = seconds(refusedAt);
        updateAuto(mode, (auto) => ({ ...auto, acceptedAgainAfterSeconds }));
        stopAutoTest("finished: the browser refused, and later accepted again");
      }
    }, 250);
  };

  timer = setInterval(() => {
    if (attempt()) {
      refusedAt = Date.now();
      const refusedAfterSeconds = seconds(started);
      updateAuto(mode, (auto) => ({
        ...auto,
        refusedAtWrite: n,
        refusedAfterSeconds,
        note: "REFUSED - now trying 4 times a second until the browser accepts again ...",
      }));
      clearInterval(timer!);
      waitForRecovery();
      return;
    }
    if (Date.now() - started > 30000) {
      stopAutoTest(
        `finished: no refusal in 30 seconds (${n} calls of setParam) - this browser has no such limit at this speed`,
      );
    }
  }, 1000 / perSecond);
}

// To tell a real reload of the page from the field just being put back to the old text:
// the time this page was loaded, and how many times it was loaded in this browser tab.
// A reload changes both. sessionStorage survives a reload and is separate for every tab.
const loadedAt = new Date().toLocaleTimeString();

let loads = 1;
try {
  loads = Number(sessionStorage.getItem("history-limit-loads") || 0) + 1;
  sessionStorage.setItem("history-limit-loads", String(loads));
} catch {
  // sessionStorage can be switched off: the time alone still tells
}

/** value of a key in the REAL address bar (not what the library says the state is) */
const inAddressBar = (key: string) => new URLSearchParams(window.location.search).get(key) ?? "";

/**
 * What the page shows, the same in both flavours.
 * field: what is in the <textarea>. state: what the library says (params.text / params.fastText).
 */
export function report(current: Stats, mode: Mode, field: string, state: { text: string; counter: number }) {
  const auto = current.auto[mode];
  const keys = paramsOf[mode];
  return {
    "this page was loaded": `at ${loadedAt}, ${loads === 1 ? "once" : `${loads} times`} in this browser tab (a reload changes both)`,
    "the browser refused to change the url": `${current.refused} times`,
    "last error": current.lastError || "none",
    "the library keeps a change to write it later": isWaitingToWrite() ? "YES, right now" : "no",
    typing: {
      "characters typed (input events)": current.typed[mode],
      "characters in the field": field.length,
      "characters in the state (the library)": state.text.length,
      "characters in the address bar": inAddressBar(keys.textKey).length,
    },
    "automatic test": {
      status: auto.note,
      "calls of setParam so far": auto.writes,
      "counter in the state (the library)": state.counter,
      "counter in the address bar": Number(inAddressBar(keys.counterKey) || 0),
      "first refused change": auto.refusedAtWrite === null ? "none yet" : `number ${auto.refusedAtWrite}`,
      "seconds until the first refusal": auto.refusedAfterSeconds ?? "-",
      "seconds until the browser accepted again": auto.acceptedAgainAfterSeconds ?? "-",
    },
  };
}

/** the short version of the code behind each tab, shown on the page next to the numbers */
export const declaration = {
  vanilla: (mode: Mode) => `import { createQueryParams } from "./queryparams/core/queryParams.js";
import { createLocationStore } from "./queryparams/core/locationStore.js";

const qp = createQueryParams({
  text: {
    default: "",
    key: "${paramsOf[mode].textKey}",${mode === "fast" ? "\n    fastChanging: true, // <- the only difference from the other tab" : ""}
    encode: (value) => value,
    decode: (value) => value,
  },
  counter: {
    default: 0,
    key: "${paramsOf[mode].counterKey}",${mode === "fast" ? "\n    fastChanging: true," : ""}
    encode: (value) => String(value),
    decode: (value) => Number(value),
  },
});

const store = createLocationStore(qp);

// state -> field
store.subscribe((params) => {
  if (textarea.value !== params.text) textarea.value = params.text;
});

// field -> state: one change of the url for every character
textarea.addEventListener("input", () => store.setParam("text", textarea.value));

// the automatic test: n = 1, 2, 3 ... many times a second
store.setParam("counter", n);
`,
  react: (mode: Mode) => `import { createUseQueryParams } from "./queryparams/react/useQueryParams.ts";

const { useQueryParams } = createUseQueryParams({
  text: {
    default: "",
    key: "${paramsOf[mode].textKey}",${mode === "fast" ? "\n    fastChanging: true, // <- the only difference from the other tab" : ""}
    encode: (value) => value,
    decode: (value) => value,
  },
  counter: {
    default: 0,
    key: "${paramsOf[mode].counterKey}",${mode === "fast" ? "\n    fastChanging: true," : ""}
    encode: (value) => String(value),
    decode: (value) => Number(value),
  },
});

function Demo() {
  const { params, setParam } = useQueryParams();

  // a controlled field: it shows what the state says,
  // one change of the url for every character
  return <textarea value={params.text} onChange={(e) => setParam("text", e.target.value)} />;
}

// the automatic test: n = 1, 2, 3 ... many times a second
setParam("counter", n);
`,
};
