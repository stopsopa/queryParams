import { useState, useSyncExternalStore } from "react";

import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { createUseQueryParams, useLocationSearch } from "../../queryparams/react/useQueryParams.ts";

// tabs: https://github.com/stopsopa/tabs (copied to demo/tabs)
import { Tabs, Tab } from "../tabs/Tabs.tsx";
import "../tabs/vanilla-tabs.css";

// <textarea data-textareaautoresize="..."> grows with its content
import "../vanilla/textareaResize.ts";

// numbers and the automatic test, shared with the native JS flavour
import {
  countTyped,
  declaration,
  defaultRate,
  historyLimitConfig,
  paramsOf,
  ratesPerSecond,
  report,
  startAutoTest,
  statsStore,
  stopAutoTest,
} from "../vanilla/historyLimit.ts";

import type { Mode } from "../vanilla/historyLimit.ts";

/**
 * Demonstration of the limit of url changes in Safari - see the two boxes in the first tab.
 *
 * The demo is on the page twice (tabs 2 and 3): with params defined as usual, and with the same
 * params defined with fastChanging: true.
 */
const { useQueryParams } = createUseQueryParams(historyLimitConfig);

const intro = {
  normal: <>The params are defined as usual. A change refused by the browser is lost.</>,
  fast: (
    <>
      The same, but both params are defined with <code>fastChanging: true</code>. A change refused by the browser is
      kept by the library and written to the url a moment later: nothing is lost.
    </>
  ),
};

function Demo({ mode }: { mode: Mode }) {
  const { params, setParam } = useQueryParams();

  const stats = useSyncExternalStore(statsStore.subscribe, statsStore.get);

  const names = paramsOf[mode];

  const text = params[names.text];

  const [rate, setRate] = useState<number>(defaultRate);

  // what is really in the <textarea> - to compare with what the state says
  const [field, setField] = useState(text);

  return (
    <div data-testid={`demo-${mode}`}>
      <p>{intro[mode]}</p>
      <div className="qp-item">
        <form className="gcp-css qp-form" onSubmit={(e) => e.preventDefault()}>
          <div className="input-wrapper">
            <select
              id={`rate-${mode}`}
              data-testid="rate"
              value={rate}
              onChange={(e) => setRate(Number(e.target.value) || defaultRate)}
            >
              <option value=""></option>
              {ratesPerSecond.map((perSecond) => (
                <option key={perSecond} value={perSecond}>
                  {perSecond} calls of setParam per second
                </option>
              ))}
            </select>
            <label htmlFor={`rate-${mode}`}>Automatic test: speed</label>
          </div>
          <div className="qp-toolbar">
            <button
              type="button"
              data-testid="auto-start"
              onClick={() => startAutoTest(mode, rate, (n) => setParam(names.counter, n))}
            >
              Start
            </button>
            <button type="button" className="secondary" data-testid="auto-stop" onClick={() => stopAutoTest()}>
              Stop
            </button>
          </div>

          <div className="input-wrapper">
            {/*
              A controlled field, the usual way in React: it shows what the state says.
              "normal": when the browser refuses a change, the state stays as it was and React puts
                        the old text back into the field: the typed character disappears.
              "fast":   the state always has what was typed, so nothing disappears.
            */}
            <textarea
              id={`text-${mode}`}
              placeholder=" "
              // the smallest height. It grows with its content: ../vanilla/textareaResize.ts
              rows={5}
              data-testid="text"
              data-textareaautoresize={`history-limit-text-${mode}`}
              value={text}
              onChange={(e) => {
                countTyped(mode);
                setParam(names.text, e.target.value);
                // after React has put back what the state says
                const element = e.target;
                queueMicrotask(() => setField(element.value));
              }}
            ></textarea>
            <label htmlFor={`text-${mode}`}>By hand: type fast, or hold a key down</label>
            <div className="helper-text">every character is one call of setParam (?{names.textKey}=...)</div>
          </div>
        </form>

        {/* nested tabs: the numbers / the code behind this tab */}
        {/* which one is open is in the url too (?v=1): the other flavour of the page opens the same one */}
        <Tabs className="qp-dump" index={params.view} onChange={(index) => setParam("view", index)}>
          <Tab label={<span data-testid="numbers-tab">numbers</span>}>
            <ace-editor
              lang="json"
              readonly=""
              data-testid="stats"
              value={JSON.stringify(report(stats, mode, field, { text, counter: params[names.counter] }), null, 2)}
            ></ace-editor>
          </Tab>
          <Tab label={<span data-testid="declaration-tab">declaration</span>}>
            <ace-editor
              lang="typescript"
              readonly=""
              data-testid="declaration"
              value={declaration.react(mode)}
            ></ace-editor>
          </Tab>
        </Tabs>
      </div>
    </div>
  );
}

export default function HistoryLimit() {
  const { params, setParam } = useQueryParams();

  // whole query string, for the link to the other flavour of this page: the same tabs (and texts) there
  const search = useLocationSearch();

  return (
    <div>
      <UrlBar />
      <nav className="qp-nav">
        <h1>History limit demo</h1>
        <span className="qp-flavour">React</span>
        <a href={window.location.pathname} className="gcp-css" data-testid="off">
          reset
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a href={`../vanilla/history-limit.html${search}`} className="gcp-css secondary" data-testid="other-flavour">
          the same in native JS
        </a>
        <a
          href={githubSourceUrl("demo/react/HistoryLimit.tsx")}
          className="gcp-css secondary"
          target="_blank"
          data-testid="source"
        >
          source
        </a>
      </nav>

      {/*
        The open tab is kept in the url (?tab=1): the component is controlled by params.tab.
        "tab" is defined with history: "push", so the back button of the browser returns to the previous tab.
      */}
      <Tabs index={params.tab} onChange={(index) => setParam("tab", index)}>
        <Tab label={<span data-testid="tab-0">1. What is this about</span>}>
          <alert-box type="warning" alert="The problem">
            <p>
              Browsers limit how often a page may change its url. <strong>Safari</strong> (and every browser on iPhone
              and iPad, they all use the engine of Safari) allows <strong>100 changes in 10 seconds</strong>. Every
              change above that is refused with{" "}
              <code>SecurityError: Attempt to use history.replaceState() more than 100 times per 10 seconds</code>,
              until the 10 seconds have passed.
            </p>
            <p>
              This library keeps the state in the url and changes the url once for every change of a value, so once for
              every typed character. Normal typing is slower than 10 characters per second and never gets there. A key
              held down (about 30 per second), a slider, or code calling <code>setParam()</code> in a loop does.
            </p>
            <p>
              The library catches the error, so nothing crashes. But the refused change is lost: the url keeps the
              previous value. What that looks like depends on the flavour:
            </p>
            <ul>
              <li>
                <strong>React</strong>: the field shows what is in the url, so characters typed while the browser
                refuses <strong>disappear from the field</strong>.
              </li>
              <li>
                <strong>native JS</strong>: the field keeps the text, but <strong>the url stops following</strong>: a
                reload or a copied link has the old text.
              </li>
            </ul>
          </alert-box>

          <alert-box type="important" alert="How to use this page">
            <p>
              Open it in <strong>Safari</strong> (or in any browser on an iPhone / iPad). In Chrome or Firefox on a
              computer nothing bad should happen: use them to compare.
            </p>
            <ol>
              <li>
                <strong>Automatic test.</strong> Press &quot;Start&quot;. The page calls{" "}
                <code>setParam(&quot;counter&quot;, n)</code> of the library the chosen number of times a second (1, 2,
                3 ...). It does not touch the url itself: the library does, with one <code>history.replaceState()</code>{" "}
                for every call, the same way as for a typed character. It goes on until Safari refuses. Expect the
                refusal at change number 101, after 100 divided by the speed seconds (5 seconds at 20 a second), and the
                browser accepting again about 10 seconds after the start. At 5 or 9 a second it should never refuse (the
                test gives up after 30 seconds).
              </li>
              <li>
                <strong>By hand.</strong> Click into the text field and type as fast as you can, or simply hold one key
                down for 5 seconds. Then compare the four numbers under &quot;typing&quot;: characters typed, in the
                field, in the state and in the address bar. When they differ, something was lost.
              </li>
              <li>
                The first line of the numbers, &quot;this page was loaded&quot;, tells a real reload of the page from
                the field just being put back to the old text: a reload changes the time and the count.
              </li>
              <li>
                Look at &quot;the browser refused to change the url&quot; and &quot;last error&quot;, and at the url bar
                on the top.
              </li>
              <li>
                <strong>The fix.</strong> Open the tab &quot;3. The demo with fastChanging: true&quot; and do the same
                things again. The browser still refuses (the counter of refusals grows), but nothing is lost: characters
                typed, in the field and in the state stay equal. Only &quot;in the address bar&quot; is behind, for a
                few seconds, and then catches up on its own. &quot;the library keeps a change to write it later&quot;
                says YES during that time.
              </li>
              <li>
                Next to the numbers there is a tab &quot;declaration&quot; with the code of the demo. The two demos
                differ by one line.
              </li>
              <li>Do the same in the other flavour of this page (link above) and compare what gets lost.</li>
            </ol>
            <p>
              &quot;reset&quot; reloads the page without the text. A reload does not give a new allowance: wait 10
              seconds.
            </p>
          </alert-box>
        </Tab>
        <Tab label={<span data-testid="tab-1">2. The demo</span>}>
          <Demo mode="normal" />
        </Tab>
        <Tab label={<span data-testid="tab-2">3. The demo with fastChanging: true</span>}>
          <Demo mode="fast" />
        </Tab>
      </Tabs>
    </div>
  );
}
