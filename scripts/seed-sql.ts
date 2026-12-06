/**
 * npm run db:seed:sql > seed.sql
 *
 * Prints the same seed as `npm run db:seed` as one insert-only SQL transaction
 * (ON CONFLICT DO NOTHING everywhere, foreign keys resolved by slug). Use it where only a SQL
 * console is available (Supabase SQL editor / MCP execute_sql) and no service-role key is at hand.
 * Contains no secrets; safe to re-run.
 */
import { buildSeedPlan } from './lib/seed-plan';
import { buildSeedSql } from './lib/seed-sql';

process.stdout.write(buildSeedSql(buildSeedPlan()));
