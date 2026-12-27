import { cloudflare } from '@cloudflare/vite-plugin'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

import { sandboxPlugin } from './scripts/sandboxPlugin'
import { webRPlugin } from './scripts/webRPlugin'

export default defineConfig({
  plugins: [
    sandboxPlugin(),
    webRPlugin(),
    react(),
    babel({
      presets: [reactCompilerPreset()],
    }),
    tailwindcss(),
    !process.env.VITEST && cloudflare(),
  ],
  // 每个 webR 测试文件会启动独立的 WASM Worker，按文件串行执行以限制峰值内存。
  test: {
    fileParallelism: false,
    ...(process.env.TEST_WEBR_PACKAGES === '1' && { reporters: ['default'], silent: false }),
  },
  optimizeDeps: { exclude: ['webr'] },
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
    // 首页图标与按需图标分开聚合，保留独立的 React 缓存。
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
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
