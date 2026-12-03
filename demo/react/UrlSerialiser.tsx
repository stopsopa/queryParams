import sourceUrl from "./sourceUrl.ts";

import { useLocation, useSearchParams } from "react-router-dom";

import { createUseQueryParams } from "../../queryparams/react/createUseQueryParams.ts";

const radioOptions = ["option1", "option2", "option3"];

const selectOptions = ["item1", "item2", "item3", "item4"];

/**
 * Parameters stored in the url: name in the url = name of the key here.
 * Each one has: default value (it also defines the type), encoder to url and decoder from url.
 */
const useQueryParams = createUseQueryParams({
  text: {
    default: "",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  radio: {
    default: "option1",
    encode: (value: string) => value,
    decode: (value: string) => value,
  },
  multiSelect: {
    default: [] as string[],
    encode: (value: string[]) => JSON.stringify(value),
    decode: (value: string) => {
      try {
        return JSON.parse(value);
      } catch {
        return [];
      }
    },
  },
  checkboxA: {
    default: false,
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
  checkboxB: {
    default: true,
    encode: (value: boolean) => (value ? "true" : "false"),
    decode: (value: string) => value === "true",
  },
});

export default function UrlSerialiser() {
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();

  const { params, diff, setParam, setParams } = useQueryParams(location.search);

  /**
   * This flavour of the hook does not write to the url on its own:
   * setParam() / setParams() return new URLSearchParams and we push it to the router.
   */
  const push = (next: URLSearchParams) => setSearchParams(next, { replace: true });

  return (
    <div>
      <nav className="qp-nav">
        <h1>UrlSerialiser Demo</h1>
        <span className="qp-flavour">React</span>
        <a href={window.location.pathname} className="gcp-css secondary" data-testid="off">
          off
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a
          href={`../vanilla/url-serialiser.html${location.search}`}
          className="gcp-css secondary"
          data-testid="other-flavour"
        >
          the same in native JS
        </a>
        <a
          href="?text=hello&radio=option2&multiSelect=%5B%22item1%22%2C%22item3%22%5D&checkboxA=true&foreign=stays"
          className="gcp-css secondary"
        >
          example
        </a>
        <a
          href={sourceUrl("demo/react/UrlSerialiser.tsx")}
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
              onChange={(e) => push(setParam("text", e.target.value))}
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
                onChange={() => push(setParam("radio", opt))}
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
                  push(
                    setParam(
                      "multiSelect",
                      selectOptions.filter((o) => (o === opt ? e.target.checked : params.multiSelect.includes(o))),
                    ),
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
              onChange={(e) => push(setParam("checkboxA", e.target.checked))}
            />
            <label htmlFor="checkboxA">Checkbox A (default: off)</label>
            <input
              type="checkbox"
              id="checkboxB"
              data-testid="checkboxB"
              checked={params.checkboxB}
              onChange={(e) => push(setParam("checkboxB", e.target.checked))}
            />
            <label htmlFor="checkboxB">Checkbox B (default: on)</label>
          </div>

          <div className="qp-toolbar">
            <button
              type="button"
              data-testid="reconfigure"
              onClick={() =>
                // many params, one url change
                push(
                  setParams({
                    text: "reconfigured",
                    radio: "option3",
                    multiSelect: ["item2", "item4"],
                    checkboxA: true,
                    checkboxB: false,
                  }),
                )
              }
            >
              Reconfigure
            </button>
            <button
              type="button"
              className="secondary"
              data-testid="reset"
              onClick={() =>
                // null = back to default = key removed from the url
                push(setParams({ text: null, radio: null, multiSelect: null, checkboxA: null, checkboxB: null }))
              }
            >
              Reset to defaults
            </button>
          </div>
        </form>

        <pre className="qp-dump" data-testid="dump">
          {JSON.stringify({ params, diff }, null, 2)}
        </pre>
      </div>
    </div>
  );
}
