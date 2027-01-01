/**
 * Core utilities shared between RDB (sync DO SQLite) and RDB_D1 (async D1)
 */

import type { Entity, DataRow } from './types.js'

/**
 * Generate a unique ID with timestamp + random component
 * Format: {base36_timestamp}_{random_6_chars}
 */
export function generateId(): string {
  const timestamp = Date.now().toString(36)
  const random = Math.random().toString(36).substring(2, 8)
  return `${timestamp}_${random}`
}

/**
 * Get current ISO timestamp
 */
export function now(): string {
  return new Date().toISOString()
}

/**
 * Valid columns for orderBy parameter
 */
const VALID_ORDER_BY_COLUMNS = ['created_at', 'updated_at', 'id'] as const

/**
 * Validate orderBy parameter to prevent SQL injection
 * @param orderBy - Column name to order by
 * @returns Valid column name, defaults to 'created_at' if invalid
 */
export function validateOrderBy(orderBy?: string): string {
  if (orderBy && (VALID_ORDER_BY_COLUMNS as readonly string[]).includes(orderBy)) {
    return orderBy
  }
  return 'created_at'
}

/**
 * Validate order parameter
 * @param order - Sort order ('asc' or 'desc')
 * @returns Uppercase SQL order, defaults to 'DESC' if invalid
 */
export function validateOrder(order?: string): 'ASC' | 'DESC' {
  return order === 'asc' ? 'ASC' : 'DESC'
}

/**
 * Transform a DataRow from the database into an Entity
 * @param row - Raw database row
 * @returns Formatted entity with parsed data and metadata
 */
export function formatEntity(row: DataRow): Entity {
  const data = JSON.parse(row.data)
  return {
    ...data,
    // id and type from the row take precedence over any values in data
    id: row.id,
    type: row.type,
    _created_at: row.created_at,
    _updated_at: row.updated_at,
  }
}
