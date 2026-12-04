import { useState } from "react";

import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { createUseQueryParams, useLocationSearch } from "../../queryparams/react/useQueryParams.ts";

// tabs: https://github.com/stopsopa/tabs (copied to demo/tabs)
import { Tabs, Tab } from "../tabs/Tabs.tsx";
import "../tabs/vanilla-tabs.css";

// the config (three variants of the same filter) and the texts, shared with the native JS flavour
import { code, dump, namedChoices, nullResetConfig, nullableChoices, verdict } from "../vanilla/nullReset.ts";

import type { Choice } from "../vanilla/nullReset.ts";

/**
 * Demonstration of "null given to a setter means: back to the default" - see the two boxes on the
 * top of the page.
 */
const { useQueryParams, qp } = createUseQueryParams(nullResetConfig);

/** the steps to do in each tab, shown on its top */
const steps = {
  problem: (
    <>
      <ol>
        <li>
          Choose <strong>low</strong>. The url gets <code>a=low</code>, the box under the choices is green.
        </li>
        <li>
          Now choose <strong>no priority</strong>. Expected: it stays selected and the url gets <code>a=none</code>.
          What happens: the selection <strong>jumps back to high</strong>, <code>a</code> disappears from the url and
          the box turns red: you chose <code>null</code>, the state is <code>"high"</code>.
        </li>
      </ol>
      <p>
        Here "no priority" is <code>null</code> in the code and the default is "high". The code is on the right.
      </p>
    </>
  ),
  ownValue: (
    <>
      <ol>
        <li>
          Do the same two clicks: <strong>low</strong>, then <strong>no priority</strong>. This time "no priority" stays
          selected and the url has <code>b=none</code>.
        </li>
        <li>
          Press "back to the default": <code>null</code> still resets, the selection returns to high.
        </li>
      </ol>
      <p>
        The same filter, but "no priority" is a value of its own: <code>"none"</code>. Nothing is <code>null</code>, so
        every choice is just a value, and <code>null</code> is still there for what it is good at: the reset button.
      </p>
    </>
  ),
  nullDefault: (
    <>
      <ol>
        <li>"no priority" is selected from the start: it is the default here.</li>
        <li>
          Choose <strong>high</strong>: the url gets <code>c=high</code>.
        </li>
        <li>
          Choose <strong>no priority</strong>: it works. The key is removed, because a default is never written to the
          url.
        </li>
      </ol>
      <p>
        The same filter with <code>null</code>, but "no priority" is the default, so "choose <code>null</code>" and
        "back to the default" are the same thing.
      </p>
    </>
  ),
};

type PickerProps<T> = {
  name: "problem" | "ownValue" | "nullDefault";
  choices: Choice<T>[];
  /** the state, from the url */
  value: T;
  /** raw value of the key of this param in the url, null: the key is not there */
  inUrl: string | null;
  onPick: (value: T) => void;
  /** only in the second tab: null given to setParam = back to the default */
  onReset?: () => void;
};

function Picker<T extends string | null>({ name, choices, value, inUrl, onPick, onReset }: PickerProps<T>) {
  // what the last click asked for. undefined = nothing clicked yet
  const [asked, setAsked] = useState<T | undefined>(undefined);

  const result = verdict(asked, value);

  return (
    <div>
      <alert-box type="important" alert="What to do here" data-testid={`${name}-steps`}>
        {steps[name]}
      </alert-box>
      <div className="qp-item">
        <form className="gcp-css qp-form" onSubmit={(e) => e.preventDefault()}>
          <h2>Priority</h2>
          <div className="radio-wrapper">
            {choices.map((choice) => {
              const id = `${name}-${choice.value === null ? "none" : choice.value}`;
              return [
                <input
                  key={id}
                  type="radio"
                  id={id}
                  name={name}
                  data-testid={id}
                  // the state decides what is selected. This is what puts the selection back to
                  // "high" in the first tab.
                  checked={value === choice.value}
                  onChange={() => {
                    setAsked(choice.value);
                    onPick(choice.value);
                  }}
                />,
                <label key={`${id}-label`} htmlFor={id}>
                  {choice.label}
                </label>,
              ];
            })}
          </div>
          {onReset && (
            <div className="qp-toolbar">
              <button
                type="button"
                className="secondary"
                data-testid={`${name}-reset`}
                onClick={() => {
                  setAsked(choices[0].value); // that is what a reset should give
                  onReset();
                }}
              >
                back to the default
              </button>
            </div>
          )}
          <alert-box type={result.ok ? "tip" : "caution"} alert={result.title} data-testid={`${name}-verdict`}>
            {result.text}
          </alert-box>
        </form>
        {/* right side: what is going on in the component (live), and its code */}
        <div className="qp-dump qp-stack">
          <h2>Data of the component, live</h2>
          <ace-editor
            lang="json"
            readonly=""
            data-testid={`${name}-dump`}
            value={JSON.stringify(dump(name, asked, value, inUrl), null, 2)}
          ></ace-editor>
          <h2>The code</h2>
          <ace-editor lang="typescript" readonly="" value={code[name]}></ace-editor>
        </div>
      </div>
    </div>
  );
}

export default function NullReset() {
  const { params, searchParams, setParam } = useQueryParams();

  // whole query string, only for the link to the other flavour of this demo
  const search = useLocationSearch();

  return (
    <div>
      <UrlBar />
      <nav className="qp-nav">
        <h1>Null and reset demo</h1>
        <span className="qp-flavour">React</span>
        <a href={window.location.pathname} className="gcp-css" data-testid="off">
          reset
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a href={`../vanilla/null-reset.html${search}`} className="gcp-css secondary" data-testid="other-flavour">
          the same in native JS
        </a>
        <a
          href={githubSourceUrl("demo/react/NullReset.tsx")}
          className="gcp-css secondary"
          target="_blank"
          data-testid="source"
        >
          source
        </a>
      </nav>

      {/*
        The open tab is kept in the url (?tab=2): the component is controlled by params.tab.
        "tab" is defined with history: "push", so the back button of the browser returns to the previous tab.
      */}
      <Tabs index={params.tab} onChange={(index) => setParam("tab", index)}>
        <Tab label={<span data-testid="tab-0">What is this about</span>}>
          <alert-box type="warning" alert="The problem">
            <p>
              In this library <code>setParam("x", null)</code> means <strong>"back to the default"</strong>: the key is
              removed from the url. That is handy for a reset button, because the code does not have to know what the
              default is.
            </p>
            <p>
              The price:{" "}
              <strong>
                a param can not hold <code>null</code> as a real value
              </strong>
              , unless <code>null</code>
              is its default. A choice which is <code>null</code> in the code can never be selected: asking for it
              resets the param instead.
            </p>
            <p>
              The example on this page is a filter "Priority" with three choices: high, low and "no priority". The first
              tab has the problem, the other two show the two ways to avoid it which work today.
            </p>
          </alert-box>

          <alert-box type="important" alert="How to use this page">
            <p>
              Go through the tabs <strong>1</strong>, <strong>2</strong> and <strong>3</strong> in this order. Each of
              them starts with the steps to do there, and a box under the choices says whether the state is what you
              chose.
            </p>
            <p>
              The open tab is in the url too (<code>tab=2</code>) and it is a step in the history: press the back button
              of the browser to walk back through the tabs.
            </p>
          </alert-box>
        </Tab>
        <Tab label={<span data-testid="tab-1">1. The problem</span>}>
          <Picker
            name="problem"
            choices={nullableChoices}
            value={params.problem}
            inUrl={searchParams.get(qp.urlKey("problem"))}
            // THE LINE THIS PAGE IS ABOUT: value can be null here, and null means "back to the default"
            onPick={(value) => setParam("problem", value)}
          />
        </Tab>
        <Tab label={<span data-testid="tab-2">2. Solution: a value of your own</span>}>
          <Picker
            name="ownValue"
            choices={namedChoices}
            value={params.ownValue}
            inUrl={searchParams.get(qp.urlKey("ownValue"))}
            onPick={(value) => setParam("ownValue", value)}
            onReset={() => setParam("ownValue", null)}
          />
        </Tab>
        <Tab label={<span data-testid="tab-3">3. Solution: null is the default</span>}>
          <Picker
            name="nullDefault"
            choices={nullableChoices}
            value={params.nullDefault}
            inUrl={searchParams.get(qp.urlKey("nullDefault"))}
            onPick={(value) => setParam("nullDefault", value)}
          />
        </Tab>
      </Tabs>
    </div>
  );
}
