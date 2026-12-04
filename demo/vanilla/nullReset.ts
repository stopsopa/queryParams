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
  // which tab of the page is open. history: "push" - the back button of the browser returns to the previous tab
  tab: {
    default: 0,
    key: "tab",
    history: "push" as const,
    encode: (value: number) => String(value),
    decode: (value: string) => (["0", "1", "2"].includes(value) ? Number(value) : 0),
  },

  // TAB 1 - THE PROBLEM
  // null is one of the values, and the default is something else.
  // setParam("problem", null) can't mean "choose null": for the library null means "back to the default".
  problem: { default: "high" as NullablePriority, key: "a", ...nullable },

  // TAB 2 - SOLUTION: a value of your own instead of null
  ownValue: {
    default: "high" as NamedPriority,
    key: "b",
    encode: (value: NamedPriority) => value,
    decode: (value: string): NamedPriority => (value === "low" || value === "none" ? value : "high"),
  },

  // TAB 3 - SOLUTION: null is the default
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

export const intro = {
  problem:
    'Here "no priority" is null in the code and the default is "high". Choose "low", then choose "no priority" and watch what is selected.',
  ownValue:
    'The same filter, but "no priority" is a value of its own: "none". Nothing is null, so every choice is just a value. null is still there for what it is good at: the reset button.',
  nullDefault: 'The same filter with null, but here "no priority" is the default. Choose "high", then "no priority".',
};
