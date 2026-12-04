import { onWriteRefused } from "../../queryparams/core/locationStore.ts";

/**
 * Shared part of the "History limit demo" (both flavours): the config, the numbers shown on the
 * page and the automatic test. No framework here.
 */

export const historyLimitConfig = {
  // which tab of the page is open: 0 = the explanation, 1 = the demo.
  // history: "push" - the back button of the browser returns to the previous tab
  tab: {
    default: 0,
    key: "tab",
    history: "push" as const,
    encode: (value: number) => String(value),
    decode: (value: string) => (value === "1" ? 1 : 0),
  },
  // the textarea: every keystroke is one change of the url
  text: { default: "", key: "t", encode: (value: string) => value, decode: (value: string) => value },
  // written by the automatic test: 1, 2, 3 ...
  counter: { default: 0, key: "n", encode: (value: number) => String(value), decode: (value: string) => Number(value) },
};

export const ratesPerSecond = [5, 9, 12, 20, 50, 100] as const;

export const defaultRate = 20;

export type Stats = {
  /** how many times the browser refused to change the url since the page was loaded */
  refused: number;
  /** message of the last error thrown by the browser */
  lastError: string;
  /** "input" events of the textarea = characters typed (or deleted) */
  typed: number;
  auto: {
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
};

const initial = (): Stats => ({
  refused: 0,
  lastError: "",
  typed: 0,
  auto: {
    running: false,
    perSecond: defaultRate,
    writes: 0,
    refusedAtWrite: null,
    refusedAfterSeconds: null,
    acceptedAgainAfterSeconds: null,
    note: "not started",
  },
});

let stats = initial();

const listeners = new Set<() => void>();

function update(change: (current: Stats) => Stats) {
  stats = change(stats);
  listeners.forEach((listener) => listener());
}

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

/** call for every "input" event of the textarea */
export function countTyped() {
  update((current) => ({ ...current, typed: current.typed + 1 }));
}

const seconds = (from: number) => Math.round((Date.now() - from) / 100) / 10;

let timer: ReturnType<typeof setInterval> | null = null;

export function stopAutoTest(note = "stopped") {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  update((current) => ({ ...current, auto: { ...current.auto, running: false, note } }));
}

/**
 * Changes the url "perSecond" times a second (write(1), write(2) ...) until the browser refuses,
 * then keeps trying 4 times a second until a write is accepted again, and stops.
 * Gives up after 30 seconds without a refusal.
 */
export function startAutoTest(perSecond: number, write: (n: number) => void) {
  stopAutoTest();

  const started = Date.now();
  let refusedAt = 0;
  let n = 0;

  update((current) => ({
    ...current,
    auto: { ...initial().auto, running: true, perSecond, note: `changing the url ${perSecond} times a second ...` },
  }));

  /** true = this write was refused */
  const attempt = () => {
    const before = stats.refused;
    n += 1;
    write(n);
    update((current) => ({ ...current, auto: { ...current.auto, writes: n } }));
    return stats.refused > before;
  };

  const waitForRecovery = () => {
    timer = setInterval(() => {
      if (!attempt()) {
        const acceptedAgainAfterSeconds = seconds(refusedAt);
        update((current) => ({ ...current, auto: { ...current.auto, acceptedAgainAfterSeconds } }));
        stopAutoTest("finished: the browser refused, and later accepted again");
      }
    }, 250);
  };

  timer = setInterval(() => {
    if (attempt()) {
      refusedAt = Date.now();
      const refusedAfterSeconds = seconds(started);
      update((current) => ({
        ...current,
        auto: {
          ...current.auto,
          refusedAtWrite: n,
          refusedAfterSeconds,
          note: "REFUSED - now trying 4 times a second until the browser accepts again ...",
        },
      }));
      clearInterval(timer!);
      waitForRecovery();
      return;
    }
    if (Date.now() - started > 30000) {
      stopAutoTest(
        `finished: no refusal in 30 seconds (${n} changes of the url) - this browser has no such limit at this speed`,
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

/** what the page shows, the same in both flavours */
export function report(current: Stats, field: string, url: string) {
  return {
    "this page was loaded": `at ${loadedAt}, ${loads === 1 ? "once" : `${loads} times`} in this browser tab (a reload changes both)`,
    "the browser refused to change the url": `${current.refused} times`,
    "last error": current.lastError || "none",
    typing: {
      "characters typed (input events)": current.typed,
      "characters in the field": field.length,
      "characters in the url": url.length,
    },
    "automatic test": {
      status: current.auto.note,
      "changes of the url so far": current.auto.writes,
      "first refused change":
        current.auto.refusedAtWrite === null ? "none yet" : `number ${current.auto.refusedAtWrite}`,
      "seconds until the first refusal": current.auto.refusedAfterSeconds ?? "-",
      "seconds until the browser accepted again": current.auto.acceptedAgainAfterSeconds ?? "-",
    },
  };
}
