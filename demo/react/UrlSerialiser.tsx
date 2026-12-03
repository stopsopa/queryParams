import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { createUseQueryParams, useLocationSearch } from "../../queryparams/react/useQueryParams.ts";

const radioOptions = ["option1", "option2", "option3"];

const selectOptions = ["item1", "item2", "item3", "item4"];

/**
 * Parameters stored in the url. Each one has: default value (it also defines the type),
 * key in the url (getParam - keep it as short as possible, urls have limited length and
 * shorter url is easier to read and share), encoder to url and decoder from url.
 */
const { useQueryParams } = createUseQueryParams({
  text: {
    default: "",
    getParam: "t",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  radio: {
    default: "option1",
    getParam: "r",
    // a change of this param adds an entry to the history of the browser: the back button returns
    // to the previous option. Other params replace the current entry (the default).
    history: "push",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  multiSelect: {
    default: [] as string[],
    getParam: "m",
    // list is serialised as comma separated values:  ?m=item2,item3
    // (good when a value can't contain a comma, like here - only known options are accepted back)
    //
    // JSON.stringify() would work as well, for any content, but the url gets ugly:
    //   ?m=%5B%22item2%22,%22item3%22%5D
    //
    // encode: (value) => JSON.stringify(value),
    // decode: (value) => JSON.parse(value), // if it throws on a damaged url, the library uses the default
    encode: (value: string[]) => value.join(","),
    decode: (value: string) => selectOptions.filter((option) => value.split(",").includes(option)),
  },
  checkboxA: {
    default: false,
    getParam: "c1",
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
  checkboxB: {
    default: true,
    getParam: "c2",
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
});

export default function UrlSerialiser() {
  // The url is the state: the hook subscribes this component to the url (no router, nothing to pass in)
  // and rerenders it when one of the params defined above changes there.
  const { params, diff, setParam } = useQueryParams();

  // whole query string, only for the link to the other flavour of this demo
  const search = useLocationSearch();

  // there is also setParams() to change many params in one go (one url change, one render):
  // setParams({ text: "abc", radio: "option2" });
  // null = back to default (key removed from the url):
  // setParams({ text: null, radio: null });

  return (
    <div>
      <UrlBar />
      <nav className="qp-nav">
        <h1>UrlSerialiser Demo</h1>
        <span className="qp-flavour">React</span>
        {/* three presets (primary buttons): no query at all (everything at default) and two opposite configurations of all fields */}
        <a href={window.location.pathname} className="gcp-css" data-testid="off">
          reset
        </a>
        <a
          href="?t=https://github.com/a/b,c:d&r=option2&m=item1,item3&c1=true&c2=false&foreign=stays"
          className="gcp-css"
          data-testid="example-a"
        >
          example A
        </a>
        <a href="?t=hello&r=option3&m=item2,item4&foreign=stays" className="gcp-css" data-testid="example-b">
          example B
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a href={`../vanilla/url-serialiser.html${search}`} className="gcp-css secondary" data-testid="other-flavour">
          the same in native JS
        </a>
        <a
          href={githubSourceUrl("demo/react/UrlSerialiser.tsx")}
          className="gcp-css secondary"
          target="_blank"
          data-testid="source"
        >
          source
        </a>
      </nav>

      <div className="qp-item" data-testid="item">
        <form className="gcp-css qp-form" onSubmit={(e) => e.preventDefault()}>
          <div className="input-wrapper">
            <input
              type="text"
              id="text"
              placeholder=" "
              data-testid="text"
              value={params.text}
              onChange={(e) => setParam("text", e.target.value)}
            />
            <label htmlFor="text">Text input</label>
          </div>

          <h2>Radio group</h2>
          <div className="radio-wrapper">
            {radioOptions.map((opt) => [
              <input
                key={opt}
                type="radio"
                id={`radio-${opt}`}
                name="radio"
                value={opt}
                data-testid={`radio-${opt}`}
                checked={params.radio === opt}
                onChange={() => setParam("radio", opt)}
              />,
              <label key={`${opt}-label`} htmlFor={`radio-${opt}`}>
                {opt}
              </label>,
            ])}
          </div>

          <h2>Multiple select</h2>
          <div className="checkbox-wrapper">
            {selectOptions.map((opt) => [
              <input
                key={opt}
                type="checkbox"
                id={`multi-${opt}`}
                data-testid={`multi-${opt}`}
                checked={params.multiSelect.includes(opt)}
                onChange={(e) =>
                  setParam(
                    "multiSelect",
                    selectOptions.filter((o) => (o === opt ? e.target.checked : params.multiSelect.includes(o))),
                  )
                }
              />,
              <label key={`${opt}-label`} htmlFor={`multi-${opt}`}>
                {opt}
              </label>,
            ])}
          </div>

          <h2>Checkboxes</h2>
          <div className="checkbox-wrapper">
            <input
              type="checkbox"
              id="checkboxA"
              data-testid="checkboxA"
              checked={params.checkboxA}
              onChange={(e) => setParam("checkboxA", e.target.checked)}
            />
            <label htmlFor="checkboxA">Checkbox A (default: off)</label>
            <input
              type="checkbox"
              id="checkboxB"
              data-testid="checkboxB"
              checked={params.checkboxB}
              onChange={(e) => setParam("checkboxB", e.target.checked)}
            />
            <label htmlFor="checkboxB">Checkbox B (default: on)</label>
          </div>
        </form>

        <ace-editor
          class="qp-dump"
          lang="json"
          readonly=""
          data-testid="dump"
          value={JSON.stringify({ params, diff }, null, 2)}
        ></ace-editor>
      </div>
    </div>
  );
}
