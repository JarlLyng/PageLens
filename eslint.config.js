import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

export default tseslint.config(
  {
    ignores: [
      // Local, gitignored: Claude Code's git worktrees live here, and each is a
      // full checkout that would be linted as part of this one.
      '.claude',
      'dist',
      'dist-store',
      'dist-safari',
      'site/dist',
      'node_modules',
      'site/node_modules',
      'scripts',
      'site/scripts',
      '**/*.config.{js,ts}',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        chrome: 'readonly',
        __STORE_BUILD__: 'readonly',
        __SAFARI_BUILD__: 'readonly',
      },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // eslint-plugin-react-hooks 7 added this rule; it flags the legitimate
      // pattern of kicking off an async load (which sets a loading state) from
      // a mount effect. Not a bug here — keep the rest of the recommended set.
      'react-hooks/set-state-in-effect': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
)
