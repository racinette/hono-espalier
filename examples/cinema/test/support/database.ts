import { asAdmin, createTestDatabase } from 'hono-espalier/testing/postgres';
import type { TestDatabase as BaseTestDatabase } from 'hono-espalier/testing/postgres';
import source from '../../database.config.js';
import type { DB } from '../../src/database/types.js';

export const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ?? 'postgres://api:api@127.0.0.1:5462/api';

export type TestDatabase = BaseTestDatabase<DB>;
export { asAdmin };

export const testDatabase = (
  options: { readonly empty?: boolean } = {},
): Promise<TestDatabase> =>
  createTestDatabase<DB>(source, { adminUrl: ADMIN_URL, ...options });
