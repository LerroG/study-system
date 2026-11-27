import babelParser from "@babel/eslint-parser";

export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: babelParser },
    rules: {
      "no-constant-binary-expression": "error",
      "no-debugger": "error",
      "no-duplicate-case": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-optional-chaining": "error",
    },
  },
  ...["ts", "tsx"].map((extension) => ({
    files: [`src/**/*.${extension}`],
    languageOptions: {
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: extension === "tsx" ? ["typescript", "jsx"] : ["typescript"] },
        },
      },
    },
  })),
];
