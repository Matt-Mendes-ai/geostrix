// TASKS.csv #446 — lint the app in CI. Only rules that catch real bugs are errors: an undefined name (a
// refactor that left a reference behind), a hook called conditionally, a duplicate key. Style is not linted.
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import react from "eslint-plugin-react";


// TASKS.csv #5335 — a call to a name that holds a value, not a function: a local `const frameChanged = !!(...)` hid the module's function of that name, so
// selecting a map frame crashed Layout (v0.2.31 to v0.2.34). Nothing else catches it: the name is defined, and it is used.
const NOT_CALLABLE = new Set(["Literal", "TemplateLiteral", "UnaryExpression", "BinaryExpression", "UpdateExpression", "ArrayExpression", "ObjectExpression", "NewExpression", "JSXElement", "JSXFragment"]);
const notCallable = (n) => !!n && (n.type === "LogicalExpression" ? notCallable(n.left) && notCallable(n.right) : n.type === "ConditionalExpression" ? notCallable(n.consequent) && notCallable(n.alternate)
  : n.type === "NewExpression" ? n.callee.name !== "Function" && n.callee.name !== "Proxy" : NOT_CALLABLE.has(n.type));
export const noCallOfValue = {
  meta: { type: "problem", schema: [], messages: { value: "'{{name}}' holds a value here, not a function (line {{line}}): it hides a function of the same name, or is not one." } },
  create: (ctx) => ({
    CallExpression(node) {
      if (node.callee.type !== "Identifier") return;
      let scope = ctx.sourceCode.getScope(node), v = null;
      for (; scope && !(v = scope.set.get(node.callee.name)); scope = scope.upper);
      const d = v?.defs.length === 1 ? v.defs[0] : null;
      if (d?.type !== "Variable" || d.parent.kind !== "const" || d.node.id.type !== "Identifier" || !notCallable(d.node.init)) return;
      ctx.report({ node, messageId: "value", data: { name: node.callee.name, line: d.node.loc.start.line } });
    },
  }),
};

export default [
  { ignores: ["dist/**", "release/**", "node_modules/**", "python-sidecar/**", "public/**", "**/*.min.js", ".claude/**" /* the side sessions' worktrees (.claude/worktrees): their own lint runs there */] },
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { "react-hooks": reactHooks, react, geostrix: { rules: { "no-call-of-value": noCallOfValue } } },
    rules: {
      "no-undef": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-self-assign": "error",
      "geostrix/no-call-of-value": "error", // #5335
      "no-unused-vars": ["warn", { args: "none", ignoreRestSiblings: true, varsIgnorePattern: "^_|^React$", caughtErrors: "none" }],
      "react/jsx-no-duplicate-props": "error", // TASKS.csv #5484 — a second title= silently replaced the reason a button was off
      "react/jsx-uses-vars": "error", // JSX use counts as use (otherwise every component reads as unused)
      "react/jsx-uses-react": "error",
      "react/jsx-no-undef": "error", // TASKS.csv #587 — a JSX component that is not imported (no-undef does not see JSX names); #445 nearly shipped ~50 of them
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "off", // many deliberate, commented omissions; the rule would be noise
    },
  },
  {
    files: ["electron/**/*.js", "scripts/**/*.mjs", "test/**/*.mjs"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node, window: "writable" } }, // the store test fakes window
    rules: { "no-undef": "error", "no-dupe-keys": "error", "no-unreachable": "error" },
  },
  { files: ["electron/**/*.js"], languageOptions: { sourceType: "commonjs" } },
  // TASKS.csv #743 — the build config (the CSP plugin, #347) and the website's two scripts were never linted
  {
    files: ["vite.config.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node } },
    rules: { "no-undef": "error", "no-dupe-keys": "error", "no-unreachable": "error" },
  },
  {
    files: ["website/**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "script", globals: { ...globals.browser } },
    rules: { "no-undef": "error", "no-dupe-keys": "error", "no-unreachable": "error" },
  },
];
