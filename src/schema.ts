/**
 * Schema initialization for @dotdo/rdb
 */

import type { SqlStorage, AsyncSqlStorage } from './types.js'

/**
 * SQL statements for creating the schema
 */
export const SCHEMA_SQL = `
-- Entities (typed JSON documents)
CREATE TABLE IF NOT EXISTS _data (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_data_type ON _data(type);
CREATE INDEX IF NOT EXISTS idx_data_created ON _data(created_at);
CREATE INDEX IF NOT EXISTS idx_data_updated ON _data(updated_at);

-- Relationships (explicit graph edges)
CREATE TABLE IF NOT EXISTS _rels (
  from_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  to_id TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (from_id, relation, to_id)
);
CREATE INDEX IF NOT EXISTS idx_rels_to ON _rels(to_id, relation);
CREATE INDEX IF NOT EXISTS idx_rels_relation ON _rels(relation);
CREATE INDEX IF NOT EXISTS idx_rels_from ON _rels(from_id);
`

/**
 * Initialize schema for sync SQL storage (DO SQLite)
 */
export function initSchema(sql: SqlStorage): void {
  // Split and execute each statement
  const statements = SCHEMA_SQL.split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  for (const stmt of statements) {
    sql.exec(stmt)
  }
}

/**
 * Initialize schema for async SQL storage (D1)
 */
export async function initSchemaAsync(sql: AsyncSqlStorage): Promise<void> {
  // D1 requires executing statements individually as single-line SQL
  // First remove all SQL comments, then split by semicolon
  const cleanedSQL = SCHEMA_SQL
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join(' ')
    .replace(/\s+/g, ' ')

  // Split by semicolon and filter empty statements
  const statements = cleanedSQL
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  // Execute each statement individually
  for (const stmt of statements) {
    await sql.exec(stmt)
  }
}

/**
 * Schema version for migrations
 */
export const SCHEMA_VERSION = 1
