import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.output/', '.wxt/', 'node_modules/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['src/entrypoints/**/*.ts'],
    languageOptions: {
      // Auto-importy WXT (defineContentScript, browser, …)
      globals: { defineContentScript: 'readonly', defineBackground: 'readonly', browser: 'readonly' },
    },
  },
);
