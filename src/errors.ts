/**
 * Custom error classes for @dotdo/rdb
 *
 * Provides structured error handling with error codes and context
 */

/**
 * Error codes for RDB errors
 */
export enum ErrorCode {
  UNKNOWN = 'RDB_UNKNOWN',
  ENTITY_NOT_FOUND = 'RDB_ENTITY_NOT_FOUND',
  INVALID_FILTER = 'RDB_INVALID_FILTER',
  RELATIONSHIP_ERROR = 'RDB_RELATIONSHIP_ERROR',
  VALIDATION_ERROR = 'RDB_VALIDATION_ERROR',
  DATA_CORRUPTION = 'RDB_DATA_CORRUPTION',
}

/**
 * Base error class for all RDB errors
 */
export class RDBError extends Error {
  readonly code: ErrorCode

  constructor(message: string, code: ErrorCode) {
    super(message)
    this.name = 'RDBError'
    this.code = code
    // Restore prototype chain for proper instanceof behavior
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Thrown when an entity is not found for get/update/delete operations
 */
export class EntityNotFoundError extends RDBError {
  readonly entityType: string
  readonly entityId: string

  constructor(entityType: string, entityId: string) {
    super(`Entity not found: ${entityType}/${entityId}`, ErrorCode.ENTITY_NOT_FOUND)
    this.name = 'EntityNotFoundError'
    this.entityType = entityType
    this.entityId = entityId
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Thrown when an unknown or invalid filter operator is used
 */
export class InvalidFilterError extends RDBError {
  readonly operator: string

  constructor(operator: string) {
    super(`Unknown filter operator: ${operator}`, ErrorCode.INVALID_FILTER)
    this.name = 'InvalidFilterError'
    this.operator = operator
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Thrown for invalid relationship operations
 */
export class RelationshipError extends RDBError {
  constructor(message: string) {
    super(message, ErrorCode.RELATIONSHIP_ERROR)
    this.name = 'RelationshipError'
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Thrown for invalid input parameters
 */
export class ValidationError extends RDBError {
  readonly field?: string

  constructor(message: string, field?: string) {
    super(message, ErrorCode.VALIDATION_ERROR)
    this.name = 'ValidationError'
    this.field = field
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/**
 * Thrown when stored data cannot be parsed (e.g., invalid JSON)
 */
export class DataCorruptionError extends RDBError {
  constructor(message: string, cause?: Error) {
    super(message, ErrorCode.DATA_CORRUPTION)
    this.name = 'DataCorruptionError'
    this.cause = cause
    Object.setPrototypeOf(this, new.target.prototype)
  }
}
