import js from '@eslint/js';
import typescript from '@typescript-eslint/eslint-plugin';

export default [
  js.configs.recommended,
  ...typescript.configs['flat/recommended'],
  {
    rules: {
      // Used to leave a field out: const { [name]: _missing, ...rest } = fields
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['test/**'],
    // Responses are checked by the assertions, not by the compiler.
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
];
