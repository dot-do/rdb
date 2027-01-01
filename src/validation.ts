/**
 * Input validation utilities for @dotdo/rdb
 *
 * Provides validation for type names, entity IDs, relation names,
 * filter operators, and filter values to prevent SQL injection
 * and other security issues.
 */

import { ValidationError } from './errors.js'

// Re-export for convenience
export { ValidationError }

/**
 * Valid filter operators (MongoDB-style)
 */
export const VALID_OPERATORS = [
  '$eq',
  '$ne',
  '$gt',
  '$gte',
  '$lt',
  '$lte',
  '$in',
  '$nin',
  '$regex',
  '$exists',
] as const

export type ValidOperator = (typeof VALID_OPERATORS)[number]

/**
 * Maximum lengths for various fields
 */
export const MAX_TYPE_NAME_LENGTH = 64
export const MAX_ENTITY_ID_LENGTH = 256
export const MAX_RELATION_NAME_LENGTH = 64
export const MAX_FILTER_VALUE_DEPTH = 10

/**
 * Pattern for valid type/relation names: alphanumeric + underscore, starting with letter or underscore
 */
const IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/

/**
 * Pattern for valid entity IDs: alphanumeric + underscore + hyphen
 */
const ENTITY_ID_PATTERN = /^[a-zA-Z0-9_-]+$/

/**
 * Pattern for path traversal attempts
 */
const PATH_TRAVERSAL_PATTERN = /\.\./

/**
 * Pattern for dangerous special characters in entity IDs
 */
const DANGEROUS_CHARS_PATTERN = /[/\\<>;'"]/

/**
 * Pattern for null bytes and control characters
 */
const CONTROL_CHARS_PATTERN = /[\x00-\x1f]/

/**
 * SQL injection patterns to detect in filter values
 */
const SQL_INJECTION_PATTERNS = [
  /'\s*;\s*(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE)/i,
  /'\s*OR\s+'?\d*'?\s*=\s*'?\d*'?/i,
  /'\s*UNION\s+SELECT/i,
  /;\s*(DROP|DELETE|UPDATE|INSERT|ALTER|TRUNCATE|CREATE)/i,
  /--[^\n]*$/,
  /\/\*.*\*\//,
]

/**
 * Validate a type name
 *
 * Rules:
 * - Cannot be null, undefined, or empty
 * - Must start with letter or underscore
 * - Can only contain alphanumeric characters and underscores
 * - Maximum length: 64 characters
 *
 * @param type - The type name to validate
 * @throws ValidationError if validation fails
 */
export function validateTypeName(type: string): void {
  if (type === null || type === undefined) {
    throw new ValidationError('Type name cannot be null or undefined', 'type')
  }

  if (typeof type !== 'string') {
    throw new ValidationError('Type name must be a string', 'type')
  }

  if (type.length === 0) {
    throw new ValidationError('Type name cannot be empty', 'type')
  }

  if (type.length > MAX_TYPE_NAME_LENGTH) {
    throw new ValidationError(`Type name exceeds maximum length of ${MAX_TYPE_NAME_LENGTH} characters`, 'type')
  }

  if (PATH_TRAVERSAL_PATTERN.test(type)) {
    throw new ValidationError('Type name contains invalid path traversal pattern', 'type')
  }

  if (!IDENTIFIER_PATTERN.test(type)) {
    throw new ValidationError(
      'Type name must start with a letter or underscore and contain only alphanumeric characters and underscores',
      'type'
    )
  }
}

/**
 * Validate an entity ID
 *
 * Rules:
 * - Cannot be null, undefined, or empty
 * - Can contain alphanumeric characters, underscores, and hyphens
 * - No path traversal patterns (..)
 * - No dangerous special characters (/, \, <, >, ;, ', ")
 * - No null bytes or control characters
 * - Maximum length: 256 characters
 *
 * @param id - The entity ID to validate
 * @throws ValidationError if validation fails
 */
export function validateEntityId(id: string): void {
  if (id === null || id === undefined) {
    throw new ValidationError('Entity ID cannot be null or undefined', 'id')
  }

  if (typeof id !== 'string') {
    throw new ValidationError('Entity ID must be a string', 'id')
  }

  if (id.length === 0) {
    throw new ValidationError('Entity ID cannot be empty', 'id')
  }

  if (id.length > MAX_ENTITY_ID_LENGTH) {
    throw new ValidationError(`Entity ID exceeds maximum length of ${MAX_ENTITY_ID_LENGTH} characters`, 'id')
  }

  if (PATH_TRAVERSAL_PATTERN.test(id)) {
    throw new ValidationError('Entity ID contains invalid path traversal pattern', 'id')
  }

  if (DANGEROUS_CHARS_PATTERN.test(id)) {
    throw new ValidationError('Entity ID contains invalid special characters', 'id')
  }

  if (CONTROL_CHARS_PATTERN.test(id)) {
    throw new ValidationError('Entity ID contains invalid control characters', 'id')
  }

  if (!ENTITY_ID_PATTERN.test(id)) {
    throw new ValidationError(
      'Entity ID can only contain alphanumeric characters, underscores, and hyphens',
      'id'
    )
  }
}

/**
 * Validate a relation name
 *
 * Rules:
 * - Cannot be null, undefined, or empty
 * - Must start with letter or underscore
 * - Can only contain alphanumeric characters and underscores
 * - Maximum length: 64 characters
 *
 * @param relation - The relation name to validate
 * @throws ValidationError if validation fails
 */
export function validateRelationName(relation: string): void {
  if (relation === null || relation === undefined) {
    throw new ValidationError('Relation name cannot be null or undefined', 'relation')
  }

  if (typeof relation !== 'string') {
    throw new ValidationError('Relation name must be a string', 'relation')
  }

  if (relation.length === 0) {
    throw new ValidationError('Relation name cannot be empty', 'relation')
  }

  if (relation.length > MAX_RELATION_NAME_LENGTH) {
    throw new ValidationError(
      `Relation name exceeds maximum length of ${MAX_RELATION_NAME_LENGTH} characters`,
      'relation'
    )
  }

  if (!IDENTIFIER_PATTERN.test(relation)) {
    throw new ValidationError(
      'Relation name must start with a letter or underscore and contain only alphanumeric characters and underscores',
      'relation'
    )
  }
}

/**
 * Validate a filter operator
 *
 * Rules:
 * - Cannot be null, undefined, or empty
 * - Must be one of the known operators: $eq, $ne, $gt, $gte, $lt, $lte, $in, $nin, $regex, $exists
 *
 * @param operator - The operator to validate
 * @throws ValidationError if validation fails
 */
export function validateFilterOperator(operator: string): void {
  if (operator === null || operator === undefined) {
    throw new ValidationError('Filter operator cannot be null or undefined', 'operator')
  }

  if (typeof operator !== 'string') {
    throw new ValidationError('Filter operator must be a string', 'operator')
  }

  if (operator.length === 0) {
    throw new ValidationError('Filter operator cannot be empty', 'operator')
  }

  if (!VALID_OPERATORS.includes(operator as ValidOperator)) {
    throw new ValidationError(`Unknown filter operator: ${operator}. Valid operators are: ${VALID_OPERATORS.join(', ')}`, 'operator')
  }
}

/**
 * Check if a string value contains potential SQL injection patterns
 *
 * @param value - The string to check
 * @returns true if potential SQL injection is detected
 */
function containsSqlInjection(value: string): boolean {
  return SQL_INJECTION_PATTERNS.some((pattern) => pattern.test(value))
}

/**
 * Validate a filter value
 *
 * Rules:
 * - Cannot be undefined
 * - Cannot be a function
 * - String values must not contain SQL injection patterns
 * - Objects cannot be nested too deeply (max 10 levels)
 *
 * @param value - The filter value to validate
 * @param depth - Current depth for recursive validation (internal use)
 * @throws ValidationError if validation fails
 */
export function validateFilterValue(value: unknown, depth = 0): void {
  if (value === undefined) {
    throw new ValidationError('Filter value cannot be undefined', 'value')
  }

  if (typeof value === 'function') {
    throw new ValidationError('Filter value cannot be a function', 'value')
  }

  if (depth > MAX_FILTER_VALUE_DEPTH) {
    throw new ValidationError('Filter value exceeds maximum nesting depth', 'value')
  }

  if (typeof value === 'string') {
    if (containsSqlInjection(value)) {
      throw new ValidationError('Filter value contains potentially dangerous SQL patterns', 'value')
    }
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      validateFilterValue(item, depth + 1)
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of Object.keys(value)) {
      validateFilterValue((value as Record<string, unknown>)[key], depth + 1)
    }
  }
}

/**
 * Validate all components of a filter object
 *
 * @param filter - The filter object to validate
 * @throws ValidationError if validation fails
 */
export function validateFilter(filter: Record<string, unknown>): void {
  if (filter === null || filter === undefined) {
    throw new ValidationError('Filter cannot be null or undefined', 'filter')
  }

  if (typeof filter !== 'object' || Array.isArray(filter)) {
    throw new ValidationError('Filter must be an object', 'filter')
  }

  for (const [field, value] of Object.entries(filter)) {
    // Field name validation - allow nested paths like "profile.name"
    const fieldParts = field.split('.')
    for (const part of fieldParts) {
      if (!IDENTIFIER_PATTERN.test(part)) {
        throw new ValidationError(`Invalid field name in filter: ${field}`, 'filter')
      }
    }

    // Check if value is an operator object
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      const keys = Object.keys(value)
      if (keys.length > 0 && keys.every((k) => k.startsWith('$'))) {
        // This is an operator object
        for (const op of keys) {
          validateFilterOperator(op)
          validateFilterValue((value as Record<string, unknown>)[op])
        }
        continue
      }
    }

    // Direct value
    validateFilterValue(value)
  }
}
