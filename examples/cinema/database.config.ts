/**
 * Where the database’s schema comes from, and what of it the API has types for. The tests give an empty
 * PostgreSQL the whole of it, and `db:types` reads the tables named here of that.
 */
import { ways } from 'hono-espalier/postgres';
import type { Source } from 'hono-espalier/postgres';

export default {
  migrations: ['migrations/*.sql'],
  // The files are goose's, with the way down in each.
  up: ways.goose,
  tables: ['public.*'],
} satisfies Source;
