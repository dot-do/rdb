/**
 * Core types for @dotdo/rdb
 */

/**
 * Entity stored in _data table
 */
export interface Entity {
  id: string
  type: string
  [key: string]: unknown
}

/**
 * Internal representation in _data table
 *
 * The index signature allows this interface to be used with SqlCursor<DataRow>
 * which requires T extends Record<string, SqlStorageValue>
 */
export interface DataRow {
  id: string
  type: string
  data: string // JSON
  created_at: string
  updated_at: string
  [key: string]: SqlStorageValue
}

/**
 * Relationship stored in _rels table
 */
export interface Relationship {
  from_id: string
  relation: string
  to_id: string
  metadata?: Record<string, unknown>
  created_at: string
}

/**
 * Options for list operations
 */
export interface ListOptions {
  limit?: number
  offset?: number
  orderBy?: string
  order?: 'asc' | 'desc'
}

/**
 * Filter operators (MongoDB-style)
 */
export type FilterOperator =
  | { $eq: unknown }
  | { $ne: unknown }
  | { $gt: number | string }
  | { $gte: number | string }
  | { $lt: number | string }
  | { $lte: number | string }
  | { $in: unknown[] }
  | { $nin: unknown[] }
  | { $regex: string }
  | { $exists: boolean }

/**
 * Filter value can be a direct value or an operator
 */
export type FilterValue = unknown | FilterOperator

/**
 * Filter object for search operations
 */
export type Filter = Record<string, FilterValue>

/**
 * Options for search operations
 */
export interface SearchOptions extends ListOptions {
  // Future: full-text search options
}

/**
 * Options for related entity queries
 */
export interface RelatedOptions {
  direction?: 'outgoing' | 'incoming' | 'both'
  limit?: number
  offset?: number
}

/**
 * Options for graph traversal
 */
export interface TraverseOptions {
  maxDepth?: number
  direction?: 'outgoing' | 'incoming' | 'both'
  includeMetadata?: boolean
}

/**
 * DBProvider interface - compatible with ai-database
 */
export interface DBProvider {
  get(type: string, id: string): Promise<Entity | null>
  list(type: string, options?: ListOptions): Promise<Entity[]>
  search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]>
  create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity>
  update(type: string, id: string, data: Record<string, unknown>): Promise<Entity>
  delete(type: string, id: string): Promise<void>
  relate(
    fromType: string,
    fromId: string,
    relation: string,
    toType: string,
    toId: string,
    metadata?: Record<string, unknown>
  ): Promise<void>
  unrelate(fromType: string, fromId: string, relation: string, toType: string, toId: string): Promise<void>
  related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]>
}

/**
 * Extended provider with graph traversal
 */
export interface DBProviderExtended extends DBProvider {
  traverse(type: string, id: string, relations: string[], options?: TraverseOptions): Promise<Entity[]>
}

/**
 * SQL storage value types - matches Cloudflare's SqlStorageValue exactly
 */
export type SqlStorageValue = ArrayBuffer | string | number | null

/**
 * SQL cursor interface - compatible with Cloudflare's SqlStorageCursor
 *
 * This interface defines the minimal subset of SqlStorageCursor that we use.
 * Cloudflare's SqlStorageCursor has additional methods (next, iterator) that
 * we don't require, making this a valid supertype.
 *
 * Note: Cloudflare's one() returns T (not nullable), but we treat it as
 * potentially null for safety when no rows match. At runtime, Cloudflare
 * throws an error if no rows match, so this is safe.
 */
export interface SqlCursor<T extends Record<string, SqlStorageValue> = Record<string, SqlStorageValue>> {
  toArray(): T[]
  one(): T
  raw<R extends SqlStorageValue[] = SqlStorageValue[]>(): IterableIterator<R>
  readonly columnNames: string[]
  readonly rowsRead: number
  readonly rowsWritten: number
}

/**
 * SQL storage interface (DO SQLite) - compatible with Cloudflare's SqlStorage
 *
 * This interface defines the minimal subset of SqlStorage that we use.
 * Cloudflare's SqlStorage has additional properties (databaseSize, Cursor, Statement)
 * that we don't require, making this a valid supertype.
 *
 * The generic constraint `T extends Record<string, SqlStorageValue>` matches
 * Cloudflare's exact signature for proper type compatibility.
 */
export interface SqlStorage {
  exec<T extends Record<string, SqlStorageValue> = Record<string, SqlStorageValue>>(
    query: string,
    ...bindings: unknown[]
  ): SqlCursor<T>
}

/**
 * Async SQL storage interface (D1)
 */
export interface AsyncSqlStorage {
  prepare(query: string): D1PreparedStatement
  exec(query: string): Promise<D1ExecResult>
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>
}


/**
 * D1 prepared statement interface
 */
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  first<T = unknown>(colName?: string): Promise<T | null>
  run<T = unknown>(): Promise<D1Result<T>>
  all<T = unknown>(): Promise<D1Result<T>>
  raw<T = unknown>(): Promise<T[]>
}

/**
 * D1 execution result
 */
export interface D1ExecResult {
  count: number
  duration: number
}

/**
 * D1 query result
 */
export interface D1Result<T = unknown> {
  results: T[]
  success: boolean
  meta: {
    duration: number
    changes: number
    last_row_id: number
    changed_db: boolean
    size_after: number
    rows_read: number
    rows_written: number
  }
}
