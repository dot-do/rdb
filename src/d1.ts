/**
 * D1 (async) implementation of RDB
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
  AsyncSqlStorage,
} from './types.js'
import { initSchemaAsync } from './schema.js'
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
 * RDB for D1 - Async relational database with _data and _rels tables
 */
export class RDB_D1 implements DBProviderExtended {
  private db: AsyncSqlStorage
  private initialized = false

  constructor(db: AsyncSqlStorage) {
    this.db = db
  }

  /**
   * Ensure schema is initialized
   */
  private async ensureSchema(): Promise<void> {
    if (!this.initialized) {
      await initSchemaAsync(this.db)
      this.initialized = true
    }
  }

  /**
   * Get entity by type and ID
   */
  async get(type: string, id: string): Promise<Entity | null> {
    await this.ensureSchema()

    const stmt = this.db.prepare(`SELECT id, type, data, created_at, updated_at FROM _data WHERE type = ? AND id = ?`)
    const result = (await stmt.bind(type, id).first()) as DataRow | null

    if (!result) return null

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
    await this.ensureSchema()

    const { limit = 100, offset = 0, orderBy = 'created_at', order = 'desc' } = options

    // Validate orderBy to prevent SQL injection
    const validOrderBy = ['created_at', 'updated_at', 'id'].includes(orderBy) ? orderBy : 'created_at'
    const validOrder = order === 'asc' ? 'ASC' : 'DESC'

    const stmt = this.db.prepare(
      `SELECT id, type, data, created_at, updated_at FROM _data
       WHERE type = ?
       ORDER BY ${validOrderBy} ${validOrder}
       LIMIT ? OFFSET ?`
    )
    const { results } = await stmt.bind(type, limit, offset).all()

    return (results as DataRow[]).map((row) => ({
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
    await this.ensureSchema()

    const { limit = 100, offset = 0, orderBy = 'created_at', order = 'desc' } = options
    const { where, params } = compileFilter(filter)

    const validOrderBy = ['created_at', 'updated_at', 'id'].includes(orderBy) ? orderBy : 'created_at'
    const validOrder = order === 'asc' ? 'ASC' : 'DESC'

    const stmt = this.db.prepare(
      `SELECT id, type, data, created_at, updated_at FROM _data
       WHERE type = ? AND ${where}
       ORDER BY ${validOrderBy} ${validOrder}
       LIMIT ? OFFSET ?`
    )
    const { results } = await stmt.bind(type, ...params, limit, offset).all()

    return (results as DataRow[]).map((row) => ({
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
    await this.ensureSchema()

    const entityId = id || generateId()
    const timestamp = now()
    const jsonData = JSON.stringify(data)

    const stmt = this.db.prepare(
      `INSERT INTO _data (id, type, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`
    )
    await stmt.bind(entityId, type, jsonData, timestamp, timestamp).run()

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
    await this.ensureSchema()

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

    const stmt = this.db.prepare(`UPDATE _data SET data = ?, updated_at = ? WHERE type = ? AND id = ?`)
    await stmt.bind(jsonData, timestamp, type, id).run()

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
    await this.ensureSchema()

    // Batch delete entity and relationships
    const stmts = [
      this.db.prepare(`DELETE FROM _data WHERE type = ? AND id = ?`).bind(type, id),
      this.db.prepare(`DELETE FROM _rels WHERE from_id = ? OR to_id = ?`).bind(id, id),
    ]
    await this.db.batch(stmts)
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
    await this.ensureSchema()

    const timestamp = now()
    const jsonMetadata = metadata ? JSON.stringify(metadata) : null

    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO _rels (from_id, relation, to_id, metadata, created_at) VALUES (?, ?, ?, ?, ?)`
    )
    await stmt.bind(fromId, relation, toId, jsonMetadata, timestamp).run()
  }

  /**
   * Remove a relationship
   */
  async unrelate(_fromType: string, fromId: string, relation: string, _toType: string, toId: string): Promise<void> {
    await this.ensureSchema()

    const stmt = this.db.prepare(`DELETE FROM _rels WHERE from_id = ? AND relation = ? AND to_id = ?`)
    await stmt.bind(fromId, relation, toId).run()
  }

  /**
   * Get related entities
   */
  async related(type: string, id: string, relation: string, options: RelatedOptions = {}): Promise<Entity[]> {
    await this.ensureSchema()

    const { direction = 'outgoing', limit = 100, offset = 0 } = options

    let relatedIds: string[]

    if (direction === 'outgoing') {
      const stmt = this.db.prepare(
        `SELECT to_id FROM _rels WHERE from_id = ? AND relation = ? LIMIT ? OFFSET ?`
      )
      const { results } = await stmt.bind(id, relation, limit, offset).all<{ to_id: string }>()
      relatedIds = results.map((r) => r.to_id)
    } else if (direction === 'incoming') {
      const stmt = this.db.prepare(
        `SELECT from_id FROM _rels WHERE to_id = ? AND relation = ? LIMIT ? OFFSET ?`
      )
      const { results } = await stmt.bind(id, relation, limit, offset).all<{ from_id: string }>()
      relatedIds = results.map((r) => r.from_id)
    } else {
      // Both directions
      const outStmt = this.db.prepare(
        `SELECT to_id as related_id FROM _rels WHERE from_id = ? AND relation = ?`
      )
      const inStmt = this.db.prepare(
        `SELECT from_id as related_id FROM _rels WHERE to_id = ? AND relation = ?`
      )
      const [outRes, inRes] = await this.db.batch<{ related_id: string }>([
        outStmt.bind(id, relation),
        inStmt.bind(id, relation),
      ])
      relatedIds = [...(outRes.results || []), ...(inRes.results || [])]
        .map((r) => r.related_id)
        .slice(offset, offset + limit)
    }

    if (relatedIds.length === 0) return []

    // Fetch entities
    const placeholders = relatedIds.map(() => '?').join(', ')
    const stmt = this.db.prepare(
      `SELECT id, type, data, created_at, updated_at FROM _data WHERE id IN (${placeholders})`
    )
    const { results } = await stmt.bind(...relatedIds).all()

    return (results as DataRow[]).map((row) => ({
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
    await this.ensureSchema()

    const { maxDepth = relations.length, direction = 'outgoing' } = options

    let currentIds = [id]
    const visited = new Set<string>([id])

    for (let depth = 0; depth < Math.min(maxDepth, relations.length); depth++) {
      const relation = relations[depth]
      const nextIds: string[] = []

      for (const currentId of currentIds) {
        let relResults: Array<{ id: string }>

        if (direction === 'outgoing') {
          const stmt = this.db.prepare(`SELECT to_id as id FROM _rels WHERE from_id = ? AND relation = ?`)
          const { results } = await stmt.bind(currentId, relation).all()
          relResults = results as Array<{ id: string }>
        } else if (direction === 'incoming') {
          const stmt = this.db.prepare(`SELECT from_id as id FROM _rels WHERE to_id = ? AND relation = ?`)
          const { results } = await stmt.bind(currentId, relation).all()
          relResults = results as Array<{ id: string }>
        } else {
          const outStmt = this.db.prepare(`SELECT to_id as id FROM _rels WHERE from_id = ? AND relation = ?`)
          const inStmt = this.db.prepare(`SELECT from_id as id FROM _rels WHERE to_id = ? AND relation = ?`)
          const [outRes, inRes] = await this.db.batch<{ id: string }>([
            outStmt.bind(currentId, relation),
            inStmt.bind(currentId, relation),
          ])
          relResults = [...(outRes.results || []), ...(inRes.results || [])]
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
    const stmt = this.db.prepare(
      `SELECT id, type, data, created_at, updated_at FROM _data WHERE id IN (${placeholders})`
    )
    const { results } = await stmt.bind(...currentIds).all()

    return (results as DataRow[]).map((row) => ({
      id: row.id,
      type: row.type,
      ...JSON.parse(row.data),
      _created_at: row.created_at,
      _updated_at: row.updated_at,
    }))
  }
}
