/**
 * Core RDB implementation for sync SQL storage (DO SQLite)
 */

import type {
  Entity,
  DataRow,
  ListOptions,
  Filter,
  SearchOptions,
  RelatedOptions,
  TraverseOptions,
  DBProviderExtended,
  SqlStorage,
} from './types.js'
import { EntityNotFoundError, DataCorruptionError } from './errors.js'
import { initSchema } from './schema.js'
import { compileFilter } from './filter.js'
import { generateId, now, validateOrderBy, validateOrder } from './core.js'
import {
  validateTypeName,
  validateEntityId,
  validateRelationName,
  validateFilter,
} from './validation.js'

/**
 * Safely parse JSON data from a row, throwing DataCorruptionError on failure
 */
function parseEntityData(row: DataRow): Record<string, unknown> {
  try {
    return JSON.parse(row.data) as Record<string, unknown>
  } catch (e) {
    throw new DataCorruptionError(
      `Failed to parse entity data for ${row.type}/${row.id}`,
      e instanceof Error ? e : undefined
    )
  }
}

/**
 * Format a DataRow into an Entity with error handling
 */
function formatEntity(row: DataRow): Entity {
  const data = parseEntityData(row)
  return {
    ...data,
    id: row.id,
    type: row.type,
    _created_at: row.created_at,
    _updated_at: row.updated_at,
  }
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
    validateTypeName(type)
    validateEntityId(id)
    this.ensureSchema()

    const results = this.sql
      .exec<DataRow>(`SELECT id, type, data, created_at, updated_at FROM _data WHERE type = ? AND id = ? LIMIT 1`, type, id)
      .toArray()

    if (results.length === 0) return null

    return formatEntity(results[0])
  }

  /**
   * List entities by type
   */
  async list(type: string, options: ListOptions = {}): Promise<Entity[]> {
    validateTypeName(type)
    this.ensureSchema()

    const { limit = 100, offset = 0, orderBy, order } = options

    const validOrderBy = validateOrderBy(orderBy)
    const validOrder = validateOrder(order)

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

    return results.map(formatEntity)
  }

  /**
   * Search entities by type and filter
   */
  async search(type: string, filter: Filter, options: SearchOptions = {}): Promise<Entity[]> {
    validateTypeName(type)
    validateFilter(filter)
    this.ensureSchema()

    const { limit = 100, offset = 0, orderBy, order } = options
    const { where, params } = compileFilter(filter)

    const validOrderBy = validateOrderBy(orderBy)
    const validOrder = validateOrder(order)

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

    return results.map(formatEntity)
  }

  /**
   * Create a new entity
   */
  async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
    validateTypeName(type)
    if (id !== undefined) {
      validateEntityId(id)
    }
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
    validateTypeName(type)
    validateEntityId(id)
    this.ensureSchema()

    // Get existing entity
    const existing = await this.get(type, id)
    if (!existing) {
      throw new EntityNotFoundError(type, id)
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
    validateTypeName(type)
    validateEntityId(id)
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
    validateTypeName(_fromType)
    validateEntityId(fromId)
    validateRelationName(relation)
    validateTypeName(_toType)
    validateEntityId(toId)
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
    validateTypeName(_fromType)
    validateEntityId(fromId)
    validateRelationName(relation)
    validateTypeName(_toType)
    validateEntityId(toId)
    this.ensureSchema()

    this.sql.exec(`DELETE FROM _rels WHERE from_id = ? AND relation = ? AND to_id = ?`, fromId, relation, toId)
  }

  /**
   * Get related entities
   */
  async related(type: string, id: string, relation: string, options: RelatedOptions = {}): Promise<Entity[]> {
    validateTypeName(type)
    validateEntityId(id)
    validateRelationName(relation)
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

    return results.map(formatEntity)
  }

  /**
   * Traverse relationships (multi-hop)
   *
   * @param type - The type of the starting entity
   * @param id - The ID of the starting entity
   * @param relations - Array of relation names to traverse in order
   * @param options - Traversal options (maxDepth, direction)
   * @returns Array of entities found at the end of traversal. Empty array if relations is empty.
   */
  async traverse(type: string, id: string, relations: string[], options: TraverseOptions = {}): Promise<Entity[]> {
    validateTypeName(type)
    validateEntityId(id)
    for (const relation of relations) {
      validateRelationName(relation)
    }
    this.ensureSchema()

    // Empty relations array means no traversal - return empty result
    if (relations.length === 0) {
      return []
    }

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

    return results.map(formatEntity)
  }
}
