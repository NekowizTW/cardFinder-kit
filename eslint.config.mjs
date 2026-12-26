import path from 'node:path';

import { includeIgnoreFile } from '@eslint/compat';
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import { configs, plugins, rules } from 'eslint-config-airbnb-extended';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';

const gitignorePath = path.resolve('.', '.gitignore');

const sharedLanguageOptions = {
  globals: {
    ...globals.browser,
  },
  ecmaVersion: 'latest',
  sourceType: 'module',
  parserOptions: {
    ecmaVersion: 'latest',
    ecmaFeatures: {
      jsx: true,
    },
  },
};

const jsConfig = defineConfig([
  {
    name: 'js/config',
    ...js.configs.recommended,
    languageOptions: sharedLanguageOptions,
  },
  plugins.stylistic,
  plugins.importX,
  ...configs.base.recommended,
  rules.base.importsStrict,
]);

const reactConfig = defineConfig([
  plugins.react,
  plugins.reactHooks,
  plugins.reactA11y,
  ...configs.react.recommended,
  rules.react.strict,
]);

export default defineConfig([
  includeIgnoreFile(gitignorePath),
  ...jsConfig,
  ...reactConfig,
  {
    name: 'custom/settings-and-rules',
    plugins: {
      'react-refresh': reactRefresh,
    },
    languageOptions: sharedLanguageOptions,
    settings: {
      'import-x/resolver': {
        node: {
          extensions: ['.js', '.jsx', '.json'],
        },
      },
    },
    rules: {
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true }, // 允許在元件檔案中額外 export 常數（例如：export const WIKI_URL = '...'）
      ],
      'import-x/no-unresolved': 'error',
      'no-restricted-syntax': ['error', 'ForInStatement', 'LabeledStatement', 'WithStatement'],
      'jsx-a11y/label-has-associated-control': ['error', {
        required: {
          some: ['nesting', 'id'],
        },
      }],
      'react/function-component-definition': ['error', {
        namedComponents: ['function-declaration', 'arrow-function'],
        unnamedComponents: 'arrow-function',
      }],
    },
  },
  // Everything above is cardFinder's config. The kit adds only what its code needs:
  {
    // .mjs modules also run under Node (node --test, cardfinder-kit-data's tools), which needs the
    // extension.
    name: 'kit/mjs-extension',
    rules: {
      'import-x/extensions': [
        'error', 'ignorePackages', { js: 'never', jsx: 'never', mjs: 'always' },
      ],
    },
  },
  {
    name: 'kit/node-files',
    files: ['*.config.{js,mjs}', '**/*.test.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // `self` is the worker's global scope.
    name: 'kit/worker',
    files: ['src/screenshot/worker.js'],
    languageOptions: { globals: { ...globals.worker } },
    rules: { 'no-restricted-globals': 'off' },
  },
  {
    // Pixel and canvas code: counters, bit packing and early skips are the clearest way to write
    // the loops, and functions fill the output buffers and canvases they are given (the parameters
    // themselves are not reassigned).
    name: 'kit/image-code',
    files: ['src/screenshot/lib/**/*.mjs', 'src/screenshot/preview.js'],
    rules: {
      'no-plusplus': 'off',
      'no-bitwise': 'off',
      'no-continue': 'off',
      'no-param-reassign': ['error', { props: false }],
    },
  },
]);
