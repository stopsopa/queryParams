/**
 * Shared part of the "Null and reset demo" (both flavours): the config and the texts.
 *
 * The same filter three times, "Priority" with the choices high / low / no priority:
 *   problem      "no priority" is null in the code, the default is "high"   -> null can't be chosen
 *   ownValue     "no priority" is a value of its own: "none"                -> works
 *   nullDefault  "no priority" is null AND it is the default                -> works
 */

export type NullablePriority = "high" | "low" | null;

export type NamedPriority = "high" | "low" | "none";

const nullable = {
  // "none" in the url means null in the code
  encode: (value: NullablePriority) => (value === null ? "none" : value),
  decode: (value: string): NullablePriority => (value === "high" || value === "low" ? value : null),
};

export const nullResetConfig = {
  // which tab of the page is open: 0 = the explanation, 1 = the problem, 2 and 3 = the two solutions.
  // history: "push" - the back button of the browser returns to the previous tab
  tab: {
    default: 0,
    key: "tab",
    history: "push" as const,
    encode: (value: number) => String(value),
    decode: (value: string) => (["1", "2", "3"].includes(value) ? Number(value) : 0),
  },

  // TAB 2 - THE PROBLEM
  // null is one of the values, and the default is something else.
  // setParam("problem", null) can't mean "choose null": for the library null means "back to the default".
  problem: { default: "high" as NullablePriority, key: "a", ...nullable },

  // TAB 3 - SOLUTION: a value of your own instead of null
  ownValue: {
    default: "high" as NamedPriority,
    key: "b",
    encode: (value: NamedPriority) => value,
    decode: (value: string): NamedPriority => (value === "low" || value === "none" ? value : "high"),
  },

  // TAB 4 - SOLUTION: null is the default
  // "back to the default" and "choose null" are then the same thing
  nullDefault: { default: null as NullablePriority, key: "c", ...nullable },
};

export type Choice<T> = { value: T; label: string };

export const nullableChoices: Choice<NullablePriority>[] = [
  { value: "high", label: "high" },
  { value: "low", label: "low" },
  { value: null, label: "no priority  (null in the code)" },
];

export const namedChoices: Choice<NamedPriority>[] = [
  { value: "high", label: "high" },
  { value: "low", label: "low" },
  { value: "none", label: 'no priority  ("none" in the code)' },
];

/** how a value is shown on the page: null, "high" ... */
export const show = (value: unknown) => JSON.stringify(value);

/**
 * The verdict under each filter: what was asked for by the last click, and what the state is now.
 * asked === undefined: nothing was clicked yet.
 */
export function verdict(asked: unknown, state: unknown) {
  if (asked === undefined) {
    return { ok: true, title: "Nothing chosen yet", text: `The state is ${show(state)}. Choose something above.` };
  }
  if (asked === state) {
    return { ok: true, title: "As expected", text: `You chose ${show(asked)} and the state is ${show(state)}.` };
  }
  return {
    ok: false,
    title: "Not what you chose",
    text: `You chose ${show(asked)} but the state is ${show(state)}: the library took null as "back to the default".`,
  };
}

export type Name = "problem" | "ownValue" | "nullDefault";

/**
 * Raw data of one filter, shown on the page as json next to the code - everything needed to see
 * what happened, without reading the url:
 *   asked     what the last click gave to setParam(). undefined: nothing was clicked yet
 *   state     params.priority, what the library says now
 *   inUrl     raw value of the key in the url, null: the key is not there
 */
export function dump(name: Name, asked: unknown, state: unknown, inUrl: string | null) {
  const { key, default: byDefault } = nullResetConfig[name];
  return {
    "1. the last call": asked === undefined ? "none yet" : `setParam("priority", ${show(asked)})`,
    "2. in the url after it": inUrl === null ? `the key "${key}" is not in the url` : `${key}=${inUrl}`,
    "3. the state after it": { "params.priority": state },
    "is the state what was asked for": asked === undefined ? "nothing was asked yet" : asked === state ? "YES" : "NO",
    "about this param": {
      "key in the url": key,
      default: byDefault,
      "is the state the default now": state === byDefault,
    },
  };
}

/** the code shown in each tab (for reading on the page - the real config is nullResetConfig above) */
export const code = {
  problem: `type Priority = "high" | "low" | null;       // "no priority" is null

priority: {
  default: "high" as Priority,
  key: "a",
  encode: (value) => (value === null ? "none" : value),
  decode: (value) => (value === "high" || value === "low" ? value : null),
},

// the radio "no priority":
setParam("priority", null);

// expected:  ?a=none   and   params.priority === null
// happens:   the key "a" is REMOVED and params.priority === "high"
//            because null given to a setter means "back to the default"
`,
  ownValue: `type Priority = "high" | "low" | "none";     // "no priority" is a value of its own

priority: {
  default: "high" as Priority,
  key: "b",
  encode: (value) => value,
  decode: (value) => (value === "low" || value === "none" ? value : "high"),
},

// the radio "no priority":
setParam("priority", "none");     // ?b=none   and   params.priority === "none"

// the button "back to the default" - null keeps its meaning:
setParam("priority", null);       // key removed, params.priority === "high"
`,
  nullDefault: `type Priority = "high" | "low" | null;       // "no priority" is null ...

priority: {
  default: null as Priority,                  // ... and it is THE DEFAULT
  key: "c",
  encode: (value) => (value === null ? "none" : value),
  decode: (value) => (value === "high" || value === "low" ? value : null),
},

// the radio "no priority":
setParam("priority", null);       // key removed, params.priority === null

// "choose null" and "back to the default" are the same thing here,
// so null works. (A default is never written to the url: there is no ?c=none.)
`,
};
