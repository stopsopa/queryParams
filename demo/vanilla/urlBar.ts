import { onLocationChange } from "../../queryparams/core/locationStore.ts";

/**
 * Current url of the page (what the library wrote to the address bar) at the very top of a demo,
 * in one line, with a button to copy it. Markup: <div class="qp-url"> in the html of the page.
 */
const pre = document.querySelector<HTMLElement>('[data-testid="url"]')!;
const button = document.querySelector<HTMLButtonElement>('[data-testid="copy"]')!;

function render() {
  pre.textContent = window.location.href;
}

// every url change made through the library (stores, navigate()) and browser back / forward
onLocationChange(render);

render();

button.addEventListener("click", async () => {
  await navigator.clipboard.writeText(window.location.href);
  button.textContent = "copied";
  setTimeout(() => (button.textContent = "copy"), 1000);
});
