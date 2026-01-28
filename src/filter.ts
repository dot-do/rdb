/**
 * Filter compilation for @dotdo/rdb
 * Converts MongoDB-style filters to SQL WHERE clauses
 */

import type { Filter, FilterValue, SqlStorageValue } from './types.js'

/**
 * Compiled filter result
 */
export interface CompiledFilter {
  where: string
  params: SqlStorageValue[]
}

/**
 * Check if value is a filter operator
 */
function isOperator(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const keys = Object.keys(value)
  return keys.length > 0 && keys.every((k) => k.startsWith('$'))
}

/**
 * Compile a single filter condition
 */
function compileCondition(field: string, value: FilterValue, params: SqlStorageValue[]): string {
  // Handle nested paths (e.g., 'profile.name')
  const jsonPath = field.includes('.') ? `json_extract(data, '$.${field}')` : `json_extract(data, '$.${field}')`

  if (!isOperator(value)) {
    // Direct equality
    params.push(value as SqlStorageValue)
    return `${jsonPath} = ?`
  }

  const conditions: string[] = []

  for (const [op, opValue] of Object.entries(value)) {
    switch (op) {
      case '$eq':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} = ?`)
        break

      case '$ne':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} != ?`)
        break

      case '$gt':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} > ?`)
        break

      case '$gte':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} >= ?`)
        break

      case '$lt':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} < ?`)
        break

      case '$lte':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} <= ?`)
        break

      case '$in':
        if (Array.isArray(opValue) && opValue.length > 0) {
          const placeholders = opValue.map(() => '?').join(', ')
          params.push(...(opValue as SqlStorageValue[]))
          conditions.push(`${jsonPath} IN (${placeholders})`)
        } else {
          conditions.push('0') // Empty $in matches nothing
        }
        break

      case '$nin':
        if (Array.isArray(opValue) && opValue.length > 0) {
          const placeholders = opValue.map(() => '?').join(', ')
          params.push(...(opValue as SqlStorageValue[]))
          conditions.push(`${jsonPath} NOT IN (${placeholders})`)
        }
        // Empty $nin matches everything (no condition added)
        break

      case '$regex':
        params.push(opValue as SqlStorageValue)
        conditions.push(`${jsonPath} REGEXP ?`)
        break

      case '$exists':
        if (opValue) {
          conditions.push(`${jsonPath} IS NOT NULL`)
        } else {
          conditions.push(`${jsonPath} IS NULL`)
        }
        break

      default:
        throw new Error(`Unknown filter operator: ${op}`)
    }
  }

  return conditions.join(' AND ')
}

/**
 * Compile a filter object to SQL WHERE clause
 */
export function compileFilter(filter: Filter): CompiledFilter {
  const params: SqlStorageValue[] = []
  const conditions: string[] = []

  for (const [field, value] of Object.entries(filter)) {
    if (value !== undefined) {
      conditions.push(compileCondition(field, value, params))
    }
  }

  return {
    where: conditions.length > 0 ? conditions.join(' AND ') : '1=1',
    params,
  }
}
