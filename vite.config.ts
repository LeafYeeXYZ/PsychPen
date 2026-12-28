import { cloudflare } from '@cloudflare/vite-plugin'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defaultClientConditions, defaultServerConditions, defineConfig } from 'vite-plus'

import { documentation } from './scripts/documentation'
import { sandboxPlugin } from './scripts/sandboxPlugin'

export default defineConfig({
  resolve: { conditions: ['psychpen-source', ...defaultClientConditions] },
  plugins: [
    !process.env.VITEST && documentation(),
    sandboxPlugin(),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
    tailwindcss(),
    !process.env.VITEST && cloudflare(),
  ],
  ssr: { resolve: { conditions: ['psychpen-source', ...defaultServerConditions] } },
  test: { maxWorkers: 3, setupFiles: ['./tests/setup.ts'] },
  worker: { format: 'es' },
  staged: {
    '*': 'vp check --fix',
  },
  fmt: {
    singleQuote: true,
    semi: false,
    sortImports: true,
    sortTailwindcss: true,
  },
  lint: {
    plugins: ['unicorn', 'typescript', 'oxc', 'react', 'jsx-a11y', 'import'],
    options: {
      typeAware: true,
      typeCheck: true,
      reportUnusedDisableDirectives: 'error',
    },
    categories: {
      correctness: 'error',
    },
    rules: {
      'eslint/block-scoped-var': 'error',
      'eslint/no-extend-native': 'error',
      'eslint/no-extra-bind': 'error',
      'eslint/no-implied-eval': 'error',
      'eslint/no-new': 'error',
      'eslint/no-shadow': 'error',
      'eslint/no-unexpected-multiline': 'error',
      'eslint/no-unneeded-ternary': 'error',
      'eslint/no-useless-concat': 'error',
      'eslint/preserve-caught-error': 'error',

      'import/no-absolute-path': 'error',
      'import/no-cycle': 'error',
      'import/no-empty-named-blocks': 'error',
      'import/no-self-import': 'error',

      'jsx-a11y/prefer-tag-over-role': 'off',

      'oxc/approx-constant': 'error',
      'oxc/misrefactored-assign-op': 'error',
      'oxc/no-this-in-exported-function': 'error',

      'react/capitalized-calls': 'error',
      'react/exhaustive-effect-dependencies': 'error',
      'react/jsx-no-comment-textnodes': 'error',
      'react/jsx-no-script-url': 'error',
      'react/memo-dependencies': 'error',
      'react/no-namespace': 'error',
      'react/no-unstable-nested-components': 'error',
      'react/react-in-jsx-scope': 'off',
      'react/rules-of-hooks': 'error',
      'react/style-prop-object': 'error',

      'typescript/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
        },
      ],
      'typescript/no-explicit-any': 'error',
      'typescript/no-generated-empty-object-type': 'error',
      'typescript/no-misused-promises': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/no-unnecessary-boolean-literal-compare': 'error',
      'typescript/no-unnecessary-template-expression': 'error',
      'typescript/no-unnecessary-type-arguments': 'error',
      'typescript/no-unnecessary-type-assertion': 'error',
      'typescript/no-unnecessary-type-constraint': 'error',
      'typescript/no-unnecessary-type-conversion': 'error',
      'typescript/no-unnecessary-type-parameters': 'warn',
      'typescript/no-unsafe-class-instance-assignment': 'error',
      'typescript/no-unsafe-enum-assignment': 'error',
      'typescript/no-unsafe-enum-comparison': 'error',
      'typescript/no-unsafe-type-assertion': 'warn',
      'typescript/require-await': 'warn',

      'unicorn/consistent-function-scoping': 'warn',
      'unicorn/no-accessor-recursion': 'error',
      'unicorn/no-array-fill-with-reference-type': 'error',
      'unicorn/no-array-reverse': 'error',
      'unicorn/no-array-sort': 'error',
      'unicorn/no-confusing-array-with': 'error',
      'unicorn/no-useless-error-capture-stack-trace': 'error',
      'unicorn/prefer-add-event-listener': 'error',
      'unicorn/require-module-specifiers': 'error',
    },
    overrides: [
      {
        files: ['shared/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: String.raw`(?:^|/)(?:\.\./)+(?:src|worker)(?:/|$)|^(?:src|worker)(?:/|$)`,
                  message: 'shared/ 不能依赖 src/ 或 worker/ 的实现',
                },
              ],
            },
          ],
        },
      },
      {
        files: ['src/agent/**', 'src/lib/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: String.raw`(?:^|/)(?:\.\./)+(?:src/)?pages(?:/|$)|^(?:src/)?pages(?:/|$)`,
                  message: 'Agent 与 src/lib 不能反向依赖 src/pages',
                },
              ],
            },
          ],
        },
      },
    ],
  },
  build: {
    // 合并首页共用的小模块，后续表单和计算保持按需加载。
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'workspace',
              tags: ['$initial'],
              test: /[\\/]src[\\/](?:hooks|lib|components[\\/]widgets)[\\/]/,
            },
            { name: 'react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/ },
            { name: 'navigation', tags: ['$initial'], test: /node_modules[\\/]lucide-react[\\/]/ },
            { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
            {
              name: 'form-icons',
              test: /node_modules[\\/]@ant-design[\\/]icons(?:-svg)?[\\/]/,
            },
          ],
        },
      },
    },
    license: { fileName: 'licenses/dependencies.md' },
    target: ['chrome124', 'edge124', 'firefox124', 'safari17.4', 'ios17.4'],
    chunkSizeWarningLimit: 1000,
    assetsDir: 'build',
  },
})
