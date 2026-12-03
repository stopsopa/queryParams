import type { DetailedHTMLProps, HTMLAttributes } from "react";

// <ace-editor> web component (loaded in lz-string.html) as a JSX element
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "ace-editor": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        class?: string;
        readonly?: string;
        value?: string;
        "min-height-lines"?: string;
      };
    }
  }
}
