import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      // web component loaded in the html of every page (react/*.html)
      "ace-editor": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        readonly?: string;
        value?: string;
      };
      // web component loaded in the html of every page (react/*.html)
      "alert-box": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        type?: "note" | "tip" | "important" | "warning" | "caution";
        alert?: string;
        "data-oneline"?: boolean | "";
      };
    }
  }
}
