import type { DetailedHTMLProps, HTMLAttributes } from "react";

// web components used in the demos (loaded in the html of each page) as JSX elements
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "ace-editor": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        class?: string;
        readonly?: string;
        value?: string;
        "min-height-lines"?: string;
      };
      "alert-box": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        type?: "note" | "tip" | "important" | "warning" | "caution";
        alert?: string;
      };
    }
  }
}
