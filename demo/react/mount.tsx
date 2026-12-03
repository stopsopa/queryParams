import { StrictMode } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "../../gcp-css.css";
import "../demo.css";

/**
 * Shared bootstrap of the React demo pages.
 * Every demo is a separate html page, react-router is used only as a source of
 * location / navigate (no routes) - the same way the library is used in a real application.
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
  const strict =
    new URLSearchParams(window.location.search).has("strict") || localStorage.getItem("strict") === "true";

  console.log(`React Strict Mode is ${strict ? "ON" : "OFF"} - enableStrictMode() / disableStrictMode() to toggle`);

  /**
   * useTransitions={false} is IMPORTANT when form controls are bound directly to the url:
   * by default react-router wraps location updates in React.startTransition(), so controlled
   * inputs get the new value with a delay (React reverts the control for a moment, caret in
   * text input jumps to the end). With false the location is updated synchronously.
   */
  const tree = <BrowserRouter useTransitions={false}>{page}</BrowserRouter>;

  createRoot(document.getElementById("root")!).render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}
