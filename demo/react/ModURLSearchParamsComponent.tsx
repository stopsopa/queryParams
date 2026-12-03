import React, { useCallback, useMemo } from "react";

import gitHubSourceUrl from "./gitHubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import { useLocation, useNavigate } from "react-router-dom";

import type { NavigateFunction } from "react-router-dom";

import { extractSearchParams } from "../../queryparams/core/queryParams.ts";
import modURLSearchParams from "../../queryparams/react/modURLSearchParams.ts";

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
const { useQueryParams, separateIndexedSearchParams, removeIndexedSearchParams } = modURLSearchParams(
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
  (key, i?: number) => `${key}-${i}`,
);

export default function ParentComponent() {
  const location = useLocation();
  const navigate = useNavigate();

  /**
   * Process of extracting list is little bit messy but I don't want to add more complexity to modURLSearchParams hook
   * We would need to find a way to correlate the way how we add prefix with the process of extracting the list for given index in prefix
   * So let's keep it custom
   */
  const list = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const indexes = new Set<number>();
    params.forEach((_, key) => {
      const match = key.match(/-(\d+)$/);
      if (match) {
        indexes.add(parseInt(match[1], 10));
      }
    });
    return Array.from(indexes).sort((a, b) => a - b);
  }, [location.search]);

  const addComponent = useCallback(() => {
    const nextIndex = list.length > 0 ? Math.max(...list) + 1 : 1;

    // We read from window.location.search directly instead of location.search to avoid
    // having location.search in the dependency array, which would recreate this callback
    // on every keystroke.
    // current url as URLSearchParams (the one from the library, to keep : , / readable in the url)
    const currentParams = extractSearchParams(window.location.search);
    currentParams.set(`t-${nextIndex}`, "");
    navigate({ search: currentParams.toString() }, { replace: true });
  }, [list, navigate]);

  /**
   * We have to wrap deleteItem with useCallback otherwise we will trigger rerender of children
   * We have to wrap to make sure we will pass exactly the same instance according to === compare which React.memo uses
   */
  const deleteItem = useCallback(
    (i: number) => {
      // 1. Read live query params
      // Reading from window.location.search directly instead of location.search.
      // If we used location.search, we would have to add it to the dependency array.
      // This would recreate deleteItem on every keystroke, which would break
      // React.memo(ChildComponent) and trigger expensive re-renders for all sibling components.
      // Conversely, omitting it from the dependency array would cause stale closures.
      //
      // 2. removeIndexedSearchParams() gives everything except the keys belonging to index i
      const nextSearchParams = removeIndexedSearchParams(window.location.search, i);

      // 3. Update URL
      navigate({ search: nextSearchParams.toString() }, { replace: true });
    },
    [navigate],
  );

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
          href={`../vanilla/url-serialiser-mod.html${location.search}`}
          className="gcp-css secondary"
          data-testid="other-flavour"
        >
          the same in native JS
        </a>
        <a
          href={gitHubSourceUrl("demo/react/ModURLSearchParamsComponent.tsx")}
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
        {list.map((i) => {
          const search = separateIndexedSearchParams(location.search, i).toString();
          /**
           * passing onDelete={deleteItem} like so is important because we are passing the same instance of function
           * that will not trigger rerender of children
           *
           * when you do
           *
           * onDelete={() => deleteItem(i)}
           *
           * you will trigger rerender of children because you are passing new instance of function
           * in each parent render so basically on every url change
           *
           * But then that means we have to pass i={i} to ChildComponent
           * for it to be able to call deleteItem(i) - by passing it's index i
           */
          return <ChildComponent key={i} i={i} search={search} navigate={navigate} onDelete={deleteItem} />;
        })}
      </div>
    </div>
  );
}
/**
 * Another aspect is that we have to wrap with React.memo() because parent will rerender
 * on any url change so it will cascade down to children
 *
 * React.memo() work like useMemo() but for components where props are used as array of dependencies for useMemo()
 * So be careful to pass the same props (the same values according to === operator) to the children components.
 *
 * That is why child gets "search" as a string with only its own params - not the entire location.search
 */
const ChildComponent = React.memo(function ChildComponent({
  i,
  search,
  navigate,
  onDelete,
}: {
  i: number;
  search: string;
  navigate: NavigateFunction;
  onDelete: (i: number) => void;
}) {
  const { params, updatedURLSearchParams, setParam, setParams } = useQueryParams(search, navigate, i);

  console.log(`render child ${i} >${search}<`);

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
          <button
            type="button"
            data-testid="reconfigure"
            onClick={() => {
              /**
               * That will trigger all of these changes in one go
               *
               * see console.log in chrome developer tools - only one render
               */
              if (params.radio === "radio2") {
                setParams({
                  text: `text-${i} second state`,
                  radio: "radio3",
                  multiSelect: [selectOptions[1], selectOptions[selectOptions.length - 2]],
                  checkboxA: true,
                  checkboxB: false,
                });

                return;
              }
              setParams({
                text: `text-${i}`,
                radio: "radio2",
                multiSelect: [selectOptions[0], selectOptions[selectOptions.length - 1]],
                checkboxA: false,
                checkboxB: true,
              });
            }}
          >
            Reconfigure #{i}
          </button>
          <button type="button" className="secondary" data-testid="delete" onClick={() => onDelete(i)}>
            Delete #{i}
          </button>
        </div>
      </form>

      <ace-editor
        class="qp-dump"
        lang="json"
        readonly=""
        data-testid="dump"
        value={JSON.stringify({ params, path: updatedURLSearchParams.toString() }, null, 2)}
      ></ace-editor>
    </div>
  );
});
