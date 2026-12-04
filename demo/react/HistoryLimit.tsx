import { useState, useSyncExternalStore } from "react";

import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { createUseQueryParams } from "../../queryparams/react/useQueryParams.ts";

// tabs: https://github.com/stopsopa/tabs (copied to demo/tabs)
import { Tabs, Tab } from "../tabs/Tabs.tsx";
import "../tabs/vanilla-tabs.css";

// <textarea data-textareaautoresize="..."> grows with its content
import "../vanilla/textareaResize.ts";

// numbers and the automatic test, shared with the native JS flavour
import {
  countTyped,
  defaultRate,
  historyLimitConfig,
  ratesPerSecond,
  report,
  startAutoTest,
  statsStore,
  stopAutoTest,
} from "../vanilla/historyLimit.ts";

/**
 * Demonstration of the limit of url changes in Safari - see the two boxes on the top of the page.
 */
const { useQueryParams } = createUseQueryParams(historyLimitConfig);

export default function HistoryLimit() {
  const { params, setParam } = useQueryParams();

  const stats = useSyncExternalStore(statsStore.subscribe, statsStore.get);

  const [rate, setRate] = useState<number>(defaultRate);

  // what is really in the <textarea> - to compare with what is in the url
  const [field, setField] = useState(params.text);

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
        <a
          href={`../vanilla/history-limit.html?tab=${params.tab}`}
          className="gcp-css secondary"
          data-testid="other-flavour"
        >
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
                down for 5 seconds. Then compare the three numbers under &quot;typing&quot;: characters typed,
                characters in the field, characters in the url. When they differ, something was lost.
              </li>
              <li>
                The first line of the numbers, &quot;this page was loaded&quot;, tells a real reload of the page from
                the field just being put back to the old text: a reload changes the time and the count.
              </li>
              <li>
                Look at &quot;the browser refused to change the url&quot; and &quot;last error&quot;, and at the url bar
                on the top.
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
          <div className="qp-item">
            <form className="gcp-css qp-form" onSubmit={(e) => e.preventDefault()}>
              <h2>Automatic test</h2>
              <div className="input-wrapper">
                <select
                  id="rate"
                  data-testid="rate"
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value) || defaultRate)}
                >
                  <option value=""></option>
                  {ratesPerSecond.map((perSecond) => (
                    <option key={perSecond} value={perSecond}>
                      {perSecond} changes of the url per second
                    </option>
                  ))}
                </select>
                <label htmlFor="rate">Speed</label>
              </div>
              <div className="qp-toolbar">
                <button
                  type="button"
                  data-testid="auto-start"
                  onClick={() => startAutoTest(rate, (n) => setParam("counter", n))}
                >
                  Start
                </button>
                <button type="button" className="secondary" data-testid="auto-stop" onClick={() => stopAutoTest()}>
                  Stop
                </button>
              </div>

              <h2>By hand</h2>
              <div className="input-wrapper">
                {/*
                  A controlled field, the usual way in React: it shows what is in the url (params.text).
                  When the browser refuses a change of the url, params.text stays as it was and React
                  puts the old text back into the field: the typed character disappears.
                */}
                <textarea
                  id="text"
                  placeholder=" "
                  // the smallest height. It grows with its content: ../vanilla/textareaResize.ts
                  rows={5}
                  data-testid="text"
                  data-textareaautoresize="history-limit-text"
                  value={params.text}
                  onChange={(e) => {
                    countTyped();
                    setParam("text", e.target.value);
                    // after React has put back what the url says
                    const element = e.target;
                    queueMicrotask(() => setField(element.value));
                  }}
                ></textarea>
                <label htmlFor="text">Type fast, or hold a key down</label>
                <div className="helper-text">every character is one change of the url (?t=...)</div>
              </div>
            </form>

            <ace-editor
              class="qp-dump"
              lang="json"
              readonly=""
              data-testid="stats"
              value={JSON.stringify(report(stats, field, params.text), null, 2)}
            ></ace-editor>
          </div>
        </Tab>
      </Tabs>
    </div>
  );
}
