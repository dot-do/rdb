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

// Core utilities (shared between RDB and RDB_D1)
export { generateId, now, validateOrderBy, validateOrder, formatEntity } from './core.js'

// Core RDB implementation (sync - for use inside DO)
export { RDB } from './rdb.js'

// Error classes
export {
  RDBError,
  EntityNotFoundError,
  InvalidFilterError,
  RelationshipError,
  ValidationError,
  DataCorruptionError,
  ErrorCode,
} from './errors.js'

// Validation utilities
export {
  validateTypeName,
  validateEntityId,
  validateRelationName,
  validateFilterOperator,
  validateFilterValue,
  validateFilter,
  VALID_OPERATORS,
  MAX_TYPE_NAME_LENGTH,
  MAX_ENTITY_ID_LENGTH,
  MAX_RELATION_NAME_LENGTH,
  MAX_FILTER_VALUE_DEPTH,
} from './validation.js'
export type { ValidOperator } from './validation.js'
