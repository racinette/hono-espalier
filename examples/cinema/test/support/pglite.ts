import { createUnitDatabase } from 'hono-espalier/testing/postgres';
import source from '../../database.config.js';
import type { DB } from '../../src/database/types.js';
import { ADMIN_URL } from './database.js';

export const emptyDatabase = createUnitDatabase<DB>(source, {
  adminUrl: ADMIN_URL,
});
