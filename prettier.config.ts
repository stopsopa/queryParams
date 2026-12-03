import type { Config } from "prettier";

const config: Config = {
  printWidth: 120,
  overrides: [
    {
      files: "*.svg", // https://stopsopa.github.io/pages/node/index.rendered.html#prettier-setup
      options: {
        parser: "html",
      },
    },
  ],
};

export default config;
