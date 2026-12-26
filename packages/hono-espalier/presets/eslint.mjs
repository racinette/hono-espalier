// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * ESLint flat configuration preset for hono-espalier APIs.
 * Keeps to types and the language; architectural structure and imports are Espalier's.
 */
export function defineEslintConfig({ tsconfigRootDir, postgres = false }) {
  return tseslint.config(
    {
      ignores: [
        'src/database/types.gen.ts',
        'src/routes.gen.ts',
        'node_modules',
        'dist',
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/restrict-template-expressions': [
          'error',
          { allowNumber: true },
        ],
        // node:test runs what describe and test return; nothing is left floating.
        '@typescript-eslint/no-floating-promises': [
          'error',
          {
            allowForKnownSafeCalls: [
              {
                from: 'package',
                package: 'node:test',
                name: ['describe', 'test', 'it', 'suite'],
              },
            ],
          },
        ],
      },
    },
    {
      files: ['test/**/*.ts'],
      rules: {
        // Fakes answer at once yet must keep the async signatures they stand in for.
        '@typescript-eslint/require-await': 'off',
        '@typescript-eslint/no-non-null-assertion': 'off',
      },
    },
    {
      files: ['**/*.js', '**/*.mjs'],
      ...tseslint.configs.disableTypeChecked,
    },
    ...(postgres
      ? [
          {
            // Here and not in the espalier since a line that needs one says why, in the comment that lets it.
            files: ['src/routes/**', 'src/shared/**'],
            rules: {
              'no-restricted-syntax': [
                'error',
                {
                  selector: 'MemberExpression[property.name=/OrThrow/]',
                  message:
                    'Only where a missing row is a mistake, said in a comment here: otherwise read the row or undefined.',
                },
              ],
            },
          },
        ]
      : []),
  );
}
