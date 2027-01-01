import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'

export default defineConfig([
  globalIgnores(['**/*', '!site/', '!site/**/', '!site/**/*.{js,mjs}', '!eslint.config.js']),
  js.configs.recommended,
  {
    files: ['site/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.nodeBuiltin },
  },
  {
    files: ['site/public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
])
