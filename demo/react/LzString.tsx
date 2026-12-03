import { useLocation, useNavigate } from "react-router-dom";

import LZString from "lz-string";

import githubSourceUrl from "./githubSourceUrl.ts";
import UrlBar from "./UrlBar.tsx";

import modURLSearchParams from "../../queryparams/react/modURLSearchParams.ts";

// config shared with the native JS flavour and with scripts/precomputeUrl.ts
import lzConfig, { languages } from "../vanilla/lzConfig.ts";

import type { Language } from "../vanilla/lzConfig.ts";

/**
 * Two params (see lzConfig.ts):
 *   lang   ?l=python   plain, readable
 *   code   ?c=...      a lot of data: compressed with LZString.compressToEncodedURIComponent()
 */
const { useQueryParams } = modURLSearchParams(lzConfig(LZString));

export default function LzStringDemo() {
  const location = useLocation();
  const navigate = useNavigate();

  const { params, updatedURLSearchParams, setParam } = useQueryParams(location.search, navigate);

  return (
    <div>
      <UrlBar />
      <nav className="qp-nav">
        <h1>LZ-String Demo</h1>
        <span className="qp-flavour">React</span>
        {/*
          three presets (primary buttons): no query at all and two snippets. href of the snippets is precomputed:
            cat demo/snippets/fibonacci.typescript.txt | node scripts/precomputeUrl.ts
            cat demo/snippets/fibonacci.python.txt | node scripts/precomputeUrl.ts --lang python
          (e2e/lz-string.e2e.ts fails when they don't match the snippets any more)
        */}
        <a href={window.location.pathname} className="gcp-css" data-testid="off">
          reset
        </a>
        <a
          href="?c=GYVwdgxgLglg9mABMGAjBBDCEYAowBciYIAtqgKYBOAlESedYgN4BQiiMwi%2BiAPIgBMNFuw6IqFKCCpIwAbjEBfVmMnTZyNJmx4kAWkQBGEQGot6MFhy9DwxStbA4VHgBspnRAF5EABnkvPl8jAK9TEJE2DggEAGc4DwA6NzgAc1wAAxRLazwAEmYYJRFfQpydGxgaJUyaB1UAekbEAAk4AHdEKDgJcE4oAlZm4ZaOOIwANwpugAsYOMRYgBMZjEWKq10kqDjR0fEwOFWhQSSjAA5EF2IKDqYqcEWAFQBPAAcKAGUIKhh3qCIZYwSTQNyvIYjZriDhHE6bPI7PZQsbXNyrVxwiiQxoHGFgd4AD26cWJCO2u320IAooTPtAKMtEG51oC3DAwDM4NwoLMuSAoO8BTi8RZKnhQqVEABWaWsIA"
          className="gcp-css"
          data-testid="example-typescript"
        >
          fibonacci in TypeScript
        </a>
        <a
          href="?l=python&c=CYUwZgBGCWBGD2A7AhgY1dAFIgXBaiALgJQQC0AfPkTgFAQP6SIQA8EATHYzxAE4hCAVz4tEteowHDRUOEjQZs5CAEZSAajkIU6LCzKdiE2mHh981fskQBzEJlXrujAA58ChTGABEMHYpYAN7QAL6kALwQQf4KepjQxKE%2BxrQAxBAAEvAA7hCE8PxCLNCEdGnpjADOyABuIPkAFtBVEKjwoBDIrbG6GAB0rgCe6ZU8w4SNSADM2nEDw6MZAKIAHq4gqIQgwBAANt2E%2BwQN8JCTp0KErlflY3N9WKoADJEQAKzvtEA"
          className="gcp-css"
          data-testid="example-python"
        >
          fibonacci in Python
        </a>
        <a href="../../" className="gcp-css secondary">
          up ..
        </a>
        <a
          href={`../vanilla/lz-string.html${location.search}`}
          className="gcp-css secondary"
          data-testid="other-flavour"
        >
          the same in native JS
        </a>
        <a
          href={githubSourceUrl("demo/react/LzString.tsx")}
          className="gcp-css secondary"
          target="_blank"
          data-testid="source"
        >
          source
        </a>
      </nav>

      <div className="qp-lz">
        <div className="gcp-css input-wrapper">
          <select
            id="lang"
            data-testid="lang"
            value={params.lang}
            onChange={(e) =>
              // empty option = back to default language
              setParam("lang", languages.includes(e.target.value as Language) ? (e.target.value as Language) : null)
            }
          >
            <option value=""></option>
            {languages.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
          </select>
          <label htmlFor="lang">Language</label>
          <div className="helper-text">
            readable param in the url: ?l=python (typescript is the default, so it is not in the url)
          </div>
        </div>

        <ace-editor
          class="qp-dump"
          lang="json"
          readonly=""
          data-testid="stats"
          value={JSON.stringify(
            {
              lang: params.lang,
              "characters of code": params.code.length,
              "in the url, compressed with lz-string": (updatedURLSearchParams.get("c") || "").length,
              "in the url, if it was not compressed": encodeURIComponent(params.code).length,
            },
            null,
            2,
          )}
        ></ace-editor>
      </div>

      {/* content of the editor is stored in the url compressed with lz-string: ?c=... */}
      {/* <ace-editor> web component is used like a textarea: value + "input" event */}
      <ace-editor
        id="code"
        lang={params.lang}
        min-height-lines="12"
        value={params.code}
        onInput={(e) => setParam("code", (e.target as HTMLElement & { value: string }).value)}
      ></ace-editor>
    </div>
  );
}
