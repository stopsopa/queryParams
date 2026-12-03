import { useState } from "react";
import { useLocationSearch } from "../../queryparams/react/useQueryParams.ts";

/**
 * Current url of the page (what the library wrote to the address bar) at the very top of a demo,
 * in one line, with a button to copy it.
 */
export default function UrlBar() {
  useLocationSearch(); // rerender on every url change

  const [copied, setCopied] = useState(false);

  const url = window.location.href;

  return (
    <div className="qp-url gcp-css">
      <pre data-testid="url">{url}</pre>
      <button
        type="button"
        className="secondary"
        data-testid="copy"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1000);
        }}
      >
        {copied ? "copied" : "copy"}
      </button>
    </div>
  );
}
