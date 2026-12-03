import { createQueryParams } from "../../queryparams/core/queryParams.ts";
import { createLocationStore } from "../../queryparams/core/locationStore.ts";

import githubSourceUrl from "./githubSourceUrl.ts";
import lzConfig, { languages } from "./lzConfig.ts";

import type { Language } from "./lzConfig.ts";

// lz-string is loaded in lz-string.html from cdn as a global
declare const LZString: typeof import("lz-string");

/**
 * Two params (see lzConfig.ts):
 *   lang   ?l=python   plain, readable
 *   code   ?c=...      a lot of data: compressed with LZString.compressToEncodedURIComponent()
 */
const qp = createQueryParams(lzConfig(LZString));

// the url of the page is the state: store reads from it and writes to it (history.replaceState)
const store = createLocationStore(qp);

// <ace-editor> web component: .value and "input" event like in a textarea
const editor = document.querySelector<HTMLElement & { value: string }>("#code")!;
const lang = document.querySelector<HTMLSelectElement>('[data-testid="lang"]')!;
const stats = document.querySelector<HTMLElement & { value: string }>('[data-testid="stats"]')!; // read only <ace-editor>
const otherFlavour = document.querySelector<HTMLAnchorElement>('[data-testid="other-flavour"]')!;

document.querySelector<HTMLAnchorElement>('[data-testid="source"]')!.href =
  githubSourceUrl("demo/vanilla/lz-string.ts");

// url -> controls
function render() {
  const params = store.getParams();

  editor.value = params.code; // does nothing when the content is the same, cursor stays
  editor.setAttribute("lang", params.lang);
  lang.value = params.lang;

  const compressed = store.getSearchParams().get(qp.urlKey("code")) || "";

  stats.value = JSON.stringify(
    {
      lang: params.lang,
      "characters of code": params.code.length,
      "in the url, compressed with lz-string": compressed.length,
      "in the url, if it was not compressed": encodeURIComponent(params.code).length,
    },
    null,
    2,
  );
  otherFlavour.href = `../react/lz-string.html${window.location.search}`;
}

store.subscribe(render);

render();

// controls -> url
editor.addEventListener("input", () => store.setParam("code", editor.value));

lang.addEventListener("change", () =>
  // empty option = back to default language
  store.setParam("lang", languages.includes(lang.value as Language) ? (lang.value as Language) : null),
);
