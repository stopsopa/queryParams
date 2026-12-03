/**
 * Config of the "LZ-String Demo", shared by everything which has to produce exactly the same url:
 *   demo/vanilla/lz-string.ts     native JS page  (LZString = global from the cdn)
 *   demo/react/LzString.tsx       React page      (LZString = "lz-string" from node_modules, bundled)
 *   scripts/precomputeUrl.ts      node            (urls of the example buttons)
 *
 * That is why the lz-string library is passed as an argument instead of being imported here.
 */
export const languages = ["typescript", "javascript", "python", "json", "html", "css", "sh", "markdown"] as const;

export type Language = (typeof languages)[number];

export const defaultLanguage: Language = "typescript";

type LZ = {
  compressToEncodedURIComponent: (input: string) => string;
  decompressFromEncodedURIComponent: (compressed: string) => string | null;
};

export default function lzConfig(LZString: LZ) {
  return {
    // simple field stays readable: ?l=python
    lang: {
      default: defaultLanguage as Language,
      getParam: "l",
      // choosing another language is a step: the back button of the browser returns to the previous one.
      // (typing in the editor replaces the current entry of the history - "code" has no history: "push")
      history: "push" as const,
      encode: (value: Language) => value,
      decode: (value: string) => (languages.includes(value as Language) ? (value as Language) : defaultLanguage),
    },
    // A lot of data with no good short representation: compressed with lz-string.
    // The value is not readable in the url any more, but it is much shorter than the plain text
    // (percent encoded source code is about 3 times longer).
    code: {
      default: "",
      getParam: "c",
      encode: (value: string) => LZString.compressToEncodedURIComponent(value),
      // the url is user input: damaged value gives null / "" - fall back to empty editor
      decode: (value: string) => LZString.decompressFromEncodedURIComponent(value) || "",
    },
  };
}
