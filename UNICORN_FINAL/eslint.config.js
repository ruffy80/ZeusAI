'use strict';

const js = require('@eslint/js');

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'client/**',
      'data/**',
      'public/**',
    ],
  },
  js.configs.recommended,
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
    },
    rules: {
      'no-redeclare': 'error',
      'no-unused-vars': 'off',
      'no-undef': 'off',
      'no-control-regex': 'off',
      'no-empty': 'off',
      'no-inner-declarations': 'off',
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
    },
  },
];
