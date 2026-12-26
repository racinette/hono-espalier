// @ts-check
import { defineEslintConfig } from 'hono-espalier/eslint';

export default defineEslintConfig({
  tsconfigRootDir: import.meta.dirname,
  postgres: true,
});
