export default [
  {
    files: ["app.js", "isabel.js", "tides.js", "tides.test.js"],
    languageOptions: {
      globals: {
        console: "readonly",
        document: "readonly",
        Element: "readonly",
        fetch: "readonly",
        HTMLButtonElement: "readonly",
        HTMLInputElement: "readonly",
      },
    },
    rules: {
      eqeqeq: "error",
      "no-undef": "error",
      "no-unreachable": "error",
      "no-unused-vars": "error",
      "no-var": "error",
      "prefer-const": "error",
    },
  },
];
