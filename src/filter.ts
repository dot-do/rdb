/**
 * Filter compilation for @dotdo/rdb
 * Converts MongoDB-style filters to SQL WHERE clauses
 */

import type { Filter, FilterValue, SqlStorageValue } from './types.js'
import { InvalidFilterError } from './errors.js'

/**
 * Compiled filter result
 */
export interface CompiledFilter {
  where: string
  params: SqlStorageValue[]
}

/**
 * Type guard: Check if value is a valid SqlStorageValue
 * SqlStorageValue = string | number | null | ArrayBuffer
 */
function isSqlStorageValue(value: unknown): value is SqlStorageValue {
  return typeof value === 'string' || typeof value === 'number' || value === null || value instanceof ArrayBuffer
}

/**
 * Convert an array of unknown values to SqlStorageValue[]
 * Filters out any non-SqlStorageValue items (in practice, filter values should be valid)
 */
function toSqlStorageValues(arr: unknown[]): SqlStorageValue[] {
  return arr.filter(isSqlStorageValue)
}

/**
 * Add a value to params if it's a valid SqlStorageValue
 * Returns true if the value was added, false otherwise
 */
function pushParam(params: SqlStorageValue[], value: unknown): boolean {
  if (isSqlStorageValue(value)) {
    params.push(value)
    return true
  }
  return false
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
    // Direct equality - handle special types
    if (value === null) {
      // SQL uses IS NULL for null comparisons
      return `${jsonPath} IS NULL`
    }
    if (typeof value === 'boolean') {
      // SQLite json_extract returns 1 for true and 0 for false
      return `${jsonPath} = ${value ? 1 : 0}`
    }
    // Type guard narrows value to SqlStorageValue (string | number | ArrayBuffer)
    if (isSqlStorageValue(value)) {
      params.push(value)
    }
    return `${jsonPath} = ?`
  }

  const conditions: string[] = []

  for (const [op, opValue] of Object.entries(value)) {
    switch (op) {
      case '$eq':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} = ?`)
        break

      case '$ne':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} != ?`)
        break

      case '$gt':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} > ?`)
        break

      case '$gte':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} >= ?`)
        break

      case '$lt':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} < ?`)
        break

      case '$lte':
        pushParam(params, opValue)
        conditions.push(`${jsonPath} <= ?`)
        break

      case '$in':
        if (Array.isArray(opValue) && opValue.length > 0) {
          const placeholders = opValue.map(() => '?').join(', ')
          params.push(...toSqlStorageValues(opValue))
          conditions.push(`${jsonPath} IN (${placeholders})`)
        } else {
          conditions.push('0') // Empty $in matches nothing
        }
        break

      case '$nin':
        if (Array.isArray(opValue) && opValue.length > 0) {
          const placeholders = opValue.map(() => '?').join(', ')
          params.push(...toSqlStorageValues(opValue))
          conditions.push(`${jsonPath} NOT IN (${placeholders})`)
        } else {
          // Empty $nin matches everything - use always-true condition
          conditions.push('1')
        }
        break

      case '$regex':
        pushParam(params, opValue)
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
        throw new InvalidFilterError(op)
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
