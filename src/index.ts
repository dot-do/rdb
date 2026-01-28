/**
 * @dotdo/rdb - Simple relational database with _data and _rels tables
 *
 * Supports:
 * - DO SQLite (sync mode inside Durable Object)
 * - D1 (async mode)
 * - Remote via rpc.do (async RPC)
 */

// Core types
export type {
  Entity,
  DataRow,
  Relationship,
  ListOptions,
  FilterOperator,
  FilterValue,
  Filter,
  SearchOptions,
  RelatedOptions,
  TraverseOptions,
  DBProvider,
  DBProviderExtended,
  SqlStorage,
  SqlCursor,
  SqlStorageValue,
  AsyncSqlStorage,
} from './types.js'

// Schema
export { SCHEMA_SQL, SCHEMA_VERSION, initSchema, initSchemaAsync } from './schema.js'

// Filter compilation
export { compileFilter } from './filter.js'
export type { CompiledFilter } from './filter.js'

// Core RDB implementation (sync - for use inside DO)
export { RDB } from './rdb.js'
