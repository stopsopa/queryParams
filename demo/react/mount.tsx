import { StrictMode } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "../../gcp-css.css";
import "../demo.css";

/**
 * Shared bootstrap of the React demo pages. Every demo is a separate html page.
 * No router: the library subscribes components to the url on its own (react/useQueryParams.ts).
 *
 * Strict mode: add ?strict to the url or run enableStrictMode() / disableStrictMode() in the console.
 */
declare global {
  interface Window {
    enableStrictMode: () => void;
    disableStrictMode: () => void;
  }
}

window.enableStrictMode = () => {
  localStorage.setItem("strict", "true");
  window.location.reload();
};

window.disableStrictMode = () => {
  localStorage.removeItem("strict");
  window.location.reload();
};

export default function mount(page: ReactNode) {
  const strict = new URLSearchParams(window.location.search).has("strict") || localStorage.getItem("strict") === "true";

  console.log(`React Strict Mode is ${strict ? "ON" : "OFF"} - enableStrictMode() / disableStrictMode() to toggle`);

  createRoot(document.getElementById("root")!).render(strict ? <StrictMode>{page}</StrictMode> : page);
}
