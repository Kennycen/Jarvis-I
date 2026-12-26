// Lint for the agent and the app's web pages. Only rules that find real mistakes: style is left to the author.
// Run from the project folder (npm run lint does): eslint --config agent/eslint.config.mjs agent apps
import globals from 'globals';

const mistakes = {
  'no-undef': 'error', 'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_', ignoreRestSiblings: true }],
  'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-dupe-else-if': 'error', 'no-duplicate-case': 'error', 'no-unreachable': 'error',
  'no-const-assign': 'error', 'no-import-assign': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error', 'no-redeclare': 'error',
  'no-func-assign': 'error', 'no-unsafe-negation': 'error', 'no-unsafe-optional-chaining': 'error', 'no-loss-of-precision': 'error',
  'no-compare-neg-zero': 'error', 'no-invalid-regexp': 'error', 'no-constant-binary-expression': 'error', 'no-async-promise-executor': 'error',
  'use-isnan': 'error', 'valid-typeof': 'error', 'getter-return': 'error', 'constructor-super': 'error', 'no-this-before-super': 'error',
};

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/target/**', '**/gen/**', 'apps/website/**'] },
  { files: ['agent/**/*.mjs'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node }, rules: mistakes },
  { files: ['apps/**/*.js'], languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, Jarvis: 'readonly' } }, rules: mistakes },
];
