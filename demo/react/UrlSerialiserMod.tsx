import React from "react";

import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { navigate } from "../../queryparams/core/locationStore.ts";
import { createUseQueryParams, useLocationSearch } from "../../queryparams/react/useQueryParams.ts";

const radioOptions = ["radio1", "radio2", "radio3"] as const;
type RadioOptionType = (typeof radioOptions)[number];
const defaultRadioOption: RadioOptionType = radioOptions[0];

const selectOptions = ["item1", "item2", "item3", "item4"] as const;
type SingleOptionType = (typeof selectOptions)[number];

type MultiSelectOptionsArray = SingleOptionType[];

/**
 * Let's define parameters names and their keys to represent them in URL
 * (getParam - keep it as short as possible, urls have limited length and
 * shorter url is easier to read and share)
 * And also default values, encoding and decoding functions
 */
const { useQueryParams } = createUseQueryParams(
  {
    text: {
      default: "",
      getParam: "t",
      encode: (value) => value,
      decode: (value) => value,
    },
    radio: {
      default: defaultRadioOption as RadioOptionType,
      getParam: "r",
      encode: (value) => value,
      decode: (value) => value as RadioOptionType,
    },
    multiSelect: {
      default: [] as MultiSelectOptionsArray,
      getParam: "m",
      // list is serialised as comma separated values:  ?m-1=item2,item3
      // (good when a value can't contain a comma, like here - only known options are accepted back)
      //
      // JSON.stringify() would work as well, for any content, but the url gets ugly:
      //   ?m-1=%5B%22item2%22,%22item3%22%5D
      //
      // encode: (value) => JSON.stringify(value),
      // decode: (value) => {
      //   try {
      //     return JSON.parse(value);
      //   } catch {
      //     return [];
      //   }
      // },
      encode: (value) => value.join(","),
      decode: (value) => selectOptions.filter((option) => value.split(",").includes(option)),
    },
    checkboxA: {
      default: false,
      getParam: "c1",
      encode: (value) => (value ? "1" : "0"),
      decode: (value) => value === "1",
    },
    checkboxB: {
      default: true,
      getParam: "c2",
      encode: (value) => (value ? "1" : "0"),
      decode: (value) => value === "1",
    },
  },
  // final key in the url for component with index i: t-1, r-1, m-1, c1-1, c2-1
  (key, i: number) => `${key}-${i}`,
);

export default function ParentComponent() {
  /**
   * The list of components is derived from the keys present in the url (t-1, r-3 ... -> 1, 3),
   * so the parent needs the whole query string: useLocationSearch() rerenders it on every url change.
   * That is cheap: the children don't rerender with it (see ChildComponent below).
   */
  const search = useLocationSearch();

  const indexes = new Set<number>();
  new URLSearchParams(search).forEach((_, key) => {
    const match = key.match(/-(\d+)$/);
    if (match) {
      indexes.add(parseInt(match[1], 10));
    }
  });
  const list = Array.from(indexes).sort((a, b) => a - b);

  const addComponent = () => {
    const nextIndex = list.length > 0 ? Math.max(...list) + 1 : 1;

    // a new component = a new key in the url. navigate() of the library writes the url and
    // notifies everything subscribed to it (this component included)
    const next = new URLSearchParams(window.location.search);
    next.set(`t-${nextIndex}`, "");
    navigate(next);
  };

  return (
    <div>
      <UrlBar />
      <nav className="qp-nav">
        <h1>UrlSerialiser Mod Demo</h1>
        <span className="qp-flavour">React</span>
        {/* three presets (primary buttons): no query at all (everything at default) and two opposite configurations of all fields */}
        <a href={window.location.pathname} className="gcp-css" data-testid="off">
          reset
        </a>
        <a
          href="?t-1=https://github.com/a/b,c:d&r-1=radio2&m-1=item1,item3&c1-1=1&c2-1=0&t-3=cccc"
          className="gcp-css"
          data-testid="example-a"
        >
          example A
        </a>
        <a
          href="?t-1=hello&r-1=radio3&m-1=item2,item4&t-3=dddd&r-3=radio2&m-3=item1,item3&c1-3=1&c2-3=0"
          className="gcp-css"
          data-testid="example-b"
        >
          example B
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a
          href={`../vanilla/url-serialiser-mod.html${search}`}
          className="gcp-css secondary"
          data-testid="other-flavour"
        >
          the same in native JS
        </a>
        <a
          href={githubSourceUrl("demo/react/UrlSerialiserMod.tsx")}
          className="gcp-css secondary"
          target="_blank"
          data-testid="source"
        >
          source
        </a>
      </nav>
      <div className="qp-toolbar gcp-css">
        <button type="button" onClick={addComponent} data-testid="add">
          Add component
        </button>
        <span data-testid="list">{list.join(", ")}</span>
      </div>
      <div>
        {list.map((i) => (
          <ChildComponent key={i} i={i} />
        ))}
      </div>
    </div>
  );
}
/**
 * Each child subscribes to the url on its own: useQueryParams(i) rerenders it only when one of
 * ITS keys (t-i, r-i, m-i, c1-i, c2-i) changes. Nothing has to be passed down from the parent.
 *
 * React.memo() is here only because the parent rerenders on every url change (it derives the list
 * from the url) - with the only prop being "i" the memo always holds, so typing in one component
 * does not rerender the others. See console.log below in chrome developer tools.
 */
const ChildComponent = React.memo(function ChildComponent({ i }: { i: number }) {
  const { params, searchParams, setParam, remove } = useQueryParams(i);

  console.log(`render child ${i} >${searchParams}<`);

  // you can interact with parameters using these two methods
  // setParam("radio", "radio2");
  // setParams({
  //   multiSelect: ["item3", "item4"],
  //   radio: "radio2",
  // });

  return (
    <div className="qp-item" data-testid={`item-${i}`}>
      <form className="gcp-css qp-form" onSubmit={(e) => e.preventDefault()}>
        <div className="input-wrapper">
          <input
            type="text"
            id={`text-${i}`}
            placeholder=" "
            data-testid="text"
            value={params.text}
            onChange={(e) => setParam("text", e.target.value)}
          />
          <label htmlFor={`text-${i}`}>Text input #{i}</label>
        </div>

        <h2>Radio group</h2>
        <div className="radio-wrapper">
          {radioOptions.map((opt) => [
            <input
              key={opt}
              type="radio"
              id={`radio-${opt}-${i}`}
              name={`radio-${i}`}
              value={opt}
              data-testid={`radio-${opt}`}
              checked={params.radio === opt}
              onChange={() => setParam("radio", opt)}
            />,
            <label key={`${opt}-label`} htmlFor={`radio-${opt}-${i}`}>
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
              id={`multi-${opt}-${i}`}
              data-testid={`multi-${opt}`}
              checked={params.multiSelect.includes(opt)}
              onChange={(e) =>
                setParam(
                  "multiSelect",
                  selectOptions.filter((o) => (o === opt ? e.target.checked : params.multiSelect.includes(o))),
                )
              }
            />,
            <label key={`${opt}-label`} htmlFor={`multi-${opt}-${i}`}>
              {opt}
            </label>,
          ])}
        </div>

        <h2>Checkboxes</h2>
        <div className="checkbox-wrapper">
          <input
            type="checkbox"
            id={`checkboxA-${i}`}
            data-testid="checkboxA"
            checked={params.checkboxA}
            onChange={(e) => setParam("checkboxA", e.target.checked)}
          />
          <label htmlFor={`checkboxA-${i}`}>Checkbox A (default: off)</label>
          <input
            type="checkbox"
            id={`checkboxB-${i}`}
            data-testid="checkboxB"
            checked={params.checkboxB}
            onChange={(e) => setParam("checkboxB", e.target.checked)}
          />
          <label htmlFor={`checkboxB-${i}`}>Checkbox B (default: on)</label>
        </div>

        <div className="qp-toolbar">
          <button type="button" className="secondary" data-testid="delete" onClick={remove}>
            Delete #{i}
          </button>
        </div>
      </form>

      <ace-editor
        class="qp-dump"
        lang="json"
        readonly=""
        data-testid="dump"
        value={JSON.stringify({ params, path: searchParams.toString() }, null, 2)}
      ></ace-editor>
    </div>
  );
});
