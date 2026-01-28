/**
 * Core RDB implementation for sync SQL storage (DO SQLite)
 */

import type {
  Entity,
  ListOptions,
  Filter,
  SearchOptions,
  RelatedOptions,
  TraverseOptions,
  DBProviderExtended,
  SqlStorage,
} from './types.js'

/**
 * Internal row type for _data table
 */
interface DataRow {
  id: string
  type: string
  data: string
  created_at: string
  updated_at: string
}
import { initSchema } from './schema.js'
import { compileFilter } from './filter.js'

/**
 * Generate a unique ID
 */
function generateId(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 8)
  return `${timestamp}_${random}`
}

/**
 * Get current ISO timestamp
 */
function now(): string {
  return new Date().toISOString()
}

/**
 * RDB - Simple relational database with _data and _rels tables
 *
 * Use this class inside a Durable Object for sync SQLite access.
 */
export class RDB implements DBProviderExtended {
  private sql: SqlStorage
  private initialized = false

  constructor(sql: SqlStorage) {
    this.sql = sql
  }

  /**
   * Ensure schema is initialized
   */
  private ensureSchema(): void {
    if (!this.initialized) {
      initSchema(this.sql)
      this.initialized = true
    }
  }

  /**
   * Get entity by type and ID
   */
  async get(type: string, id: string): Promise<Entity | null> {
    this.ensureSchema()

    const results = this.sql
      .exec<DataRow>(`SELECT id, type, data, created_at, updated_at FROM _data WHERE type = ? AND id = ? LIMIT 1`, type, id)
      .toArray()

    if (results.length === 0) return null

    const result = results[0]
    return {
      id: result.id,
      type: result.type,
      ...JSON.parse(result.data),
      _created_at: result.created_at,
      _updated_at: result.updated_at,
    }
  }

  /**
   * List entities by type
   */
  async list(type: string, options: ListOptions = {}): Promise<Entity[]> {
    this.ensureSchema()

    const { limit = 100, offset = 0, orderBy = 'created_at', order = 'desc' } = options

    // Validate orderBy to prevent SQL injection
    const validOrderBy = ['created_at', 'updated_at', 'id'].includes(orderBy) ? orderBy : 'created_at'
    const validOrder = order === 'asc' ? 'ASC' : 'DESC'

    const results = this.sql
      .exec<DataRow>(
        `SELECT id, type, data, created_at, updated_at FROM _data
         WHERE type = ?
         ORDER BY ${validOrderBy} ${validOrder}
         LIMIT ? OFFSET ?`,
        type,
        limit,
        offset
      )
      .toArray()

    return results.map((row) => ({
      id: row.id,
      type: row.type,
      ...JSON.parse(row.data),
      _created_at: row.created_at,
      _updated_at: row.updated_at,
    }))
  }

  /**
   * Search entities by type and filter
   */
  async search(type: string, filter: Filter, options: SearchOptions = {}): Promise<Entity[]> {
    this.ensureSchema()

    const { limit = 100, offset = 0, orderBy = 'created_at', order = 'desc' } = options
    const { where, params } = compileFilter(filter)

    const validOrderBy = ['created_at', 'updated_at', 'id'].includes(orderBy) ? orderBy : 'created_at'
    const validOrder = order === 'asc' ? 'ASC' : 'DESC'

    const results = this.sql
      .exec<DataRow>(
        `SELECT id, type, data, created_at, updated_at FROM _data
         WHERE type = ? AND ${where}
         ORDER BY ${validOrderBy} ${validOrder}
         LIMIT ? OFFSET ?`,
        type,
        ...params,
        limit,
        offset
      )
      .toArray()

    return results.map((row) => ({
      id: row.id,
      type: row.type,
      ...JSON.parse(row.data),
      _created_at: row.created_at,
      _updated_at: row.updated_at,
    }))
  }

  /**
   * Create a new entity
   */
  async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
    this.ensureSchema()

    const entityId = id || generateId()
    const timestamp = now()
    const jsonData = JSON.stringify(data)

    this.sql.exec(
      `INSERT INTO _data (id, type, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      entityId,
      type,
      jsonData,
      timestamp,
      timestamp
    )

    return {
      id: entityId,
      type,
      ...data,
      _created_at: timestamp,
      _updated_at: timestamp,
    }
  }

  /**
   * Update an existing entity
   */
  async update(type: string, id: string, data: Record<string, unknown>): Promise<Entity> {
    this.ensureSchema()

    // Get existing entity
    const existing = await this.get(type, id)
    if (!existing) {
      throw new Error(`Entity not found: ${type}/${id}`)
    }

    // Merge data
    const { _created_at, _updated_at, id: _, type: __, ...existingData } = existing
    const merged = { ...existingData, ...data }
    const timestamp = now()
    const jsonData = JSON.stringify(merged)

    this.sql.exec(`UPDATE _data SET data = ?, updated_at = ? WHERE type = ? AND id = ?`, jsonData, timestamp, type, id)

    return {
      id,
      type,
      ...merged,
      _created_at: _created_at as string,
      _updated_at: timestamp,
    }
  }

  /**
   * Delete an entity and its relationships
   */
  async delete(type: string, id: string): Promise<void> {
    this.ensureSchema()

    // Delete entity
    this.sql.exec(`DELETE FROM _data WHERE type = ? AND id = ?`, type, id)

    // Delete relationships (both directions)
    this.sql.exec(`DELETE FROM _rels WHERE from_id = ? OR to_id = ?`, id, id)
  }

  /**
   * Create a relationship between entities
   */
  async relate(
    _fromType: string,
    fromId: string,
    relation: string,
    _toType: string,
    toId: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    this.ensureSchema()

    const timestamp = now()
    const jsonMetadata = metadata ? JSON.stringify(metadata) : null

    this.sql.exec(
      `INSERT OR REPLACE INTO _rels (from_id, relation, to_id, metadata, created_at) VALUES (?, ?, ?, ?, ?)`,
      fromId,
      relation,
      toId,
      jsonMetadata,
      timestamp
    )
  }

  /**
   * Remove a relationship
   */
  async unrelate(_fromType: string, fromId: string, relation: string, _toType: string, toId: string): Promise<void> {
    this.ensureSchema()

    this.sql.exec(`DELETE FROM _rels WHERE from_id = ? AND relation = ? AND to_id = ?`, fromId, relation, toId)
  }

  /**
   * Get related entities
   */
  async related(type: string, id: string, relation: string, options: RelatedOptions = {}): Promise<Entity[]> {
    this.ensureSchema()

    const { direction = 'outgoing', limit = 100, offset = 0 } = options

    let relatedIds: string[]

    if (direction === 'outgoing') {
      const results = this.sql
        .exec(`SELECT to_id FROM _rels WHERE from_id = ? AND relation = ? LIMIT ? OFFSET ?`, id, relation, limit, offset)
        .toArray()
      relatedIds = results.map((r) => r.to_id as string)
    } else if (direction === 'incoming') {
      const results = this.sql
        .exec(
          `SELECT from_id FROM _rels WHERE to_id = ? AND relation = ? LIMIT ? OFFSET ?`,
          id,
          relation,
          limit,
          offset
        )
        .toArray()
      relatedIds = results.map((r) => r.from_id as string)
    } else {
      // Both directions
      const outgoing = this.sql
        .exec(`SELECT to_id as related_id FROM _rels WHERE from_id = ? AND relation = ?`, id, relation)
        .toArray()
      const incoming = this.sql
        .exec(`SELECT from_id as related_id FROM _rels WHERE to_id = ? AND relation = ?`, id, relation)
        .toArray()
      relatedIds = [...outgoing, ...incoming].map((r) => r.related_id as string).slice(offset, offset + limit)
    }

    if (relatedIds.length === 0) return []

    // Fetch entities
    const placeholders = relatedIds.map(() => '?').join(', ')
    const results = this.sql
      .exec<DataRow>(`SELECT id, type, data, created_at, updated_at FROM _data WHERE id IN (${placeholders})`, ...relatedIds)
      .toArray()

    return results.map((row) => ({
      id: row.id,
      type: row.type,
      ...JSON.parse(row.data),
      _created_at: row.created_at,
      _updated_at: row.updated_at,
    }))
  }

  /**
   * Traverse relationships (multi-hop)
   */
  async traverse(type: string, id: string, relations: string[], options: TraverseOptions = {}): Promise<Entity[]> {
    this.ensureSchema()

    const { maxDepth = relations.length, direction = 'outgoing' } = options

    let currentIds = [id]
    const visited = new Set<string>([id])

    for (let depth = 0; depth < Math.min(maxDepth, relations.length); depth++) {
      const relation = relations[depth]
      const nextIds: string[] = []

      for (const currentId of currentIds) {
        let relResults: Array<{ id: string }>

        if (direction === 'outgoing') {
          relResults = this.sql
            .exec(`SELECT to_id as id FROM _rels WHERE from_id = ? AND relation = ?`, currentId, relation)
            .toArray() as Array<{ id: string }>
        } else if (direction === 'incoming') {
          relResults = this.sql
            .exec(`SELECT from_id as id FROM _rels WHERE to_id = ? AND relation = ?`, currentId, relation)
            .toArray() as Array<{ id: string }>
        } else {
          const out = this.sql
            .exec(`SELECT to_id as id FROM _rels WHERE from_id = ? AND relation = ?`, currentId, relation)
            .toArray() as Array<{ id: string }>
          const inc = this.sql
            .exec(`SELECT from_id as id FROM _rels WHERE to_id = ? AND relation = ?`, currentId, relation)
            .toArray() as Array<{ id: string }>
          relResults = [...out, ...inc]
        }

        for (const { id: relatedId } of relResults) {
          if (!visited.has(relatedId)) {
            visited.add(relatedId)
            nextIds.push(relatedId)
          }
        }
      }

      currentIds = nextIds
      if (currentIds.length === 0) break
    }

    // Fetch final entities
    if (currentIds.length === 0) return []

    const placeholders = currentIds.map(() => '?').join(', ')
    const results = this.sql
      .exec<DataRow>(`SELECT id, type, data, created_at, updated_at FROM _data WHERE id IN (${placeholders})`, ...currentIds)
      .toArray()

    return results.map((row) => ({
      id: row.id,
      type: row.type,
      ...JSON.parse(row.data),
      _created_at: row.created_at,
      _updated_at: row.updated_at,
    }))
  }
}
