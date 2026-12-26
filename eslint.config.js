import tseslint from 'typescript-eslint';

const BROWSER_GLOBALS = [
  'window', 'document', 'localStorage', 'sessionStorage', 'navigator', 'AudioContext',
  'HTMLCanvasElement', 'HTMLElement', 'requestAnimationFrame', 'fetch',
].map((name) => ({ name, message: 'src/engine and src/content must stay free of DOM / browser APIs.' }));

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      eqeqeq: 'error',
      'prefer-const': 'error',
    },
  },
  {
    // Architectural invariant 1: strict engine/UI boundary. Invariant 2: no ambient randomness or clocks.
    files: ['src/engine/**/*.ts', 'src/content/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', ...BROWSER_GLOBALS],
      'no-restricted-imports': ['error', { patterns: ['react', 'react-dom', 'react/*', 'react-dom/*', 'zustand', '**/ui/**', '**/audio/**'] }],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG streams in engine/rng.ts.' },
        { object: 'Date', property: 'now', message: 'The engine must be deterministic.' },
      ],
    },
  },
);
