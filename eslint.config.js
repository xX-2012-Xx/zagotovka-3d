/* Линтер проекта: ищет реальные ошибки, стиль — предупреждениями.
   Запуск: npm run lint */
const commonRules = {
  // ошибки: то, что почти всегда баг
  'no-undef': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-redeclare': 'error',
  'no-obj-calls': 'error',
  'valid-typeof': 'error',
  'no-self-assign': 'error',
  'no-cond-assign': 'error',

  // предупреждения: стиль и потенциальные баги
  'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
  'eqeqeq': ['warn', 'smart'],
  'no-var': 'warn',
  'prefer-const': 'warn',
  'no-empty': ['warn', { allowEmptyCatch: false }],
  'no-fallthrough': 'warn',
  'no-shadow': 'warn'
};

module.exports = [
  {
    ignores: ['node_modules/**', '.coverage-tmp/**']
  },
  {
    files: ['js/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        localStorage: 'readonly',
        location: 'readonly',
        Image: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        performance: 'readonly',
        matchMedia: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        Blob: 'readonly',
        FileReader: 'readonly',
        alert: 'readonly',
        confirm: 'readonly',
        prompt: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        Path2D: 'readonly',
        ResizeObserver: 'readonly',
        getComputedStyle: 'readonly',
        console: 'readonly'
      }
    },
    rules: commonRules
  },
  {
    files: ['tests/**/*.cjs', 'tests/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'writable',
        process: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        Buffer: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        fetch: 'readonly',
        WebSocket: 'readonly',
        performance: 'readonly',
        structuredClone: 'readonly',
        globalThis: 'readonly',
        window: 'readonly'
      }
    },
    rules: commonRules
  }
];
