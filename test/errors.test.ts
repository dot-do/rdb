/**
 * Error handling tests for @dotdo/rdb
 *
 * Tests custom error classes and proper error throwing behavior
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { env } from 'cloudflare:test'
import { compileFilter } from '../src/filter.js'
import {
  RDBError,
  EntityNotFoundError,
  InvalidFilterError,
  RelationshipError,
  ValidationError,
  DataCorruptionError,
  ErrorCode,
} from '../src/errors.js'
import type { RDBObject } from '../src/worker.js'

declare module 'cloudflare:test' {
  interface ProvidedEnv {
    RDB: DurableObjectNamespace<RDBObject>
  }
}

describe('Custom Error Classes', () => {
  describe('RDBError base class', () => {
    it('should be an instance of Error', () => {
      const error = new RDBError('Test message', ErrorCode.UNKNOWN)
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
    })

    it('should have correct name property', () => {
      const error = new RDBError('Test message', ErrorCode.UNKNOWN)
      expect(error.name).toBe('RDBError')
    })

    it('should have message property', () => {
      const error = new RDBError('Test message', ErrorCode.UNKNOWN)
      expect(error.message).toBe('Test message')
    })

    it('should have code property', () => {
      const error = new RDBError('Test message', ErrorCode.UNKNOWN)
      expect(error.code).toBe(ErrorCode.UNKNOWN)
    })
  })

  describe('EntityNotFoundError', () => {
    it('should be an instance of Error and RDBError', () => {
      const error = new EntityNotFoundError('user', '123')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
      expect(error).toBeInstanceOf(EntityNotFoundError)
    })

    it('should have correct name property', () => {
      const error = new EntityNotFoundError('user', '123')
      expect(error.name).toBe('EntityNotFoundError')
    })

    it('should have descriptive message', () => {
      const error = new EntityNotFoundError('user', '123')
      expect(error.message).toContain('user')
      expect(error.message).toContain('123')
    })

    it('should have ENTITY_NOT_FOUND code', () => {
      const error = new EntityNotFoundError('user', '123')
      expect(error.code).toBe(ErrorCode.ENTITY_NOT_FOUND)
    })

    it('should store entity type and id', () => {
      const error = new EntityNotFoundError('user', '123')
      expect(error.entityType).toBe('user')
      expect(error.entityId).toBe('123')
    })
  })

  describe('InvalidFilterError', () => {
    it('should be an instance of Error and RDBError', () => {
      const error = new InvalidFilterError('$unknown')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
      expect(error).toBeInstanceOf(InvalidFilterError)
    })

    it('should have correct name property', () => {
      const error = new InvalidFilterError('$unknown')
      expect(error.name).toBe('InvalidFilterError')
    })

    it('should have descriptive message', () => {
      const error = new InvalidFilterError('$unknown')
      expect(error.message).toContain('$unknown')
    })

    it('should have INVALID_FILTER code', () => {
      const error = new InvalidFilterError('$unknown')
      expect(error.code).toBe(ErrorCode.INVALID_FILTER)
    })

    it('should store the operator', () => {
      const error = new InvalidFilterError('$badop')
      expect(error.operator).toBe('$badop')
    })
  })

  describe('RelationshipError', () => {
    it('should be an instance of Error and RDBError', () => {
      const error = new RelationshipError('Invalid relationship operation')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
      expect(error).toBeInstanceOf(RelationshipError)
    })

    it('should have correct name property', () => {
      const error = new RelationshipError('Invalid relationship operation')
      expect(error.name).toBe('RelationshipError')
    })

    it('should have message property', () => {
      const error = new RelationshipError('Cannot create self-referencing relation')
      expect(error.message).toBe('Cannot create self-referencing relation')
    })

    it('should have RELATIONSHIP_ERROR code', () => {
      const error = new RelationshipError('test')
      expect(error.code).toBe(ErrorCode.RELATIONSHIP_ERROR)
    })
  })

  describe('ValidationError', () => {
    it('should be an instance of Error and RDBError', () => {
      const error = new ValidationError('Invalid input')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
      expect(error).toBeInstanceOf(ValidationError)
    })

    it('should have correct name property', () => {
      const error = new ValidationError('Invalid input')
      expect(error.name).toBe('ValidationError')
    })

    it('should have message property', () => {
      const error = new ValidationError('Entity type cannot be empty')
      expect(error.message).toBe('Entity type cannot be empty')
    })

    it('should have VALIDATION_ERROR code', () => {
      const error = new ValidationError('test')
      expect(error.code).toBe(ErrorCode.VALIDATION_ERROR)
    })

    it('should optionally store field name', () => {
      const error = new ValidationError('Invalid value', 'email')
      expect(error.field).toBe('email')
    })
  })

  describe('DataCorruptionError', () => {
    it('should be an instance of Error and RDBError', () => {
      const error = new DataCorruptionError('Failed to parse JSON')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(RDBError)
      expect(error).toBeInstanceOf(DataCorruptionError)
    })

    it('should have correct name property', () => {
      const error = new DataCorruptionError('Failed to parse JSON')
      expect(error.name).toBe('DataCorruptionError')
    })

    it('should have message property', () => {
      const error = new DataCorruptionError('Corrupted data in entity')
      expect(error.message).toBe('Corrupted data in entity')
    })

    it('should have DATA_CORRUPTION code', () => {
      const error = new DataCorruptionError('test')
      expect(error.code).toBe(ErrorCode.DATA_CORRUPTION)
    })

    it('should optionally store original error', () => {
      const originalError = new SyntaxError('Unexpected token')
      const error = new DataCorruptionError('Failed to parse', originalError)
      expect(error.cause).toBe(originalError)
    })
  })

  describe('ErrorCode enum', () => {
    it('should have all expected error codes', () => {
      expect(ErrorCode.UNKNOWN).toBeDefined()
      expect(ErrorCode.ENTITY_NOT_FOUND).toBeDefined()
      expect(ErrorCode.INVALID_FILTER).toBeDefined()
      expect(ErrorCode.RELATIONSHIP_ERROR).toBeDefined()
      expect(ErrorCode.VALIDATION_ERROR).toBeDefined()
      expect(ErrorCode.DATA_CORRUPTION).toBeDefined()
    })

    it('should have unique values for each code', () => {
      const codes = [
        ErrorCode.UNKNOWN,
        ErrorCode.ENTITY_NOT_FOUND,
        ErrorCode.INVALID_FILTER,
        ErrorCode.RELATIONSHIP_ERROR,
        ErrorCode.VALIDATION_ERROR,
        ErrorCode.DATA_CORRUPTION,
      ]
      const uniqueCodes = new Set(codes)
      expect(uniqueCodes.size).toBe(codes.length)
    })
  })
})

describe('Error Throwing Behavior', () => {
  // Note: Testing error throwing through Durable Object stubs has issues with
  // vitest-pool-workers isolated storage (errors cross the JSRPC boundary).
  // These tests verify error throwing behavior at the function level instead.

  describe('InvalidFilterError in compileFilter()', () => {
    it('should throw InvalidFilterError for unknown operators', () => {
      expect(() => compileFilter({ name: { $unknown: 'test' } })).toThrow(InvalidFilterError)
    })

    it('should throw error with the unknown operator', () => {
      try {
        compileFilter({ name: { $badOperator: 'test' } })
        expect.fail('Expected InvalidFilterError to be thrown')
      } catch (error) {
        expect(error).toBeInstanceOf(InvalidFilterError)
        const e = error as InvalidFilterError
        expect(e.operator).toBe('$badOperator')
        expect(e.code).toBe(ErrorCode.INVALID_FILTER)
      }
    })

    it('should not throw for valid operators', () => {
      // These should not throw
      expect(() => compileFilter({ name: { $eq: 'test' } })).not.toThrow()
      expect(() => compileFilter({ name: { $ne: 'test' } })).not.toThrow()
      expect(() => compileFilter({ age: { $gt: 18 } })).not.toThrow()
      expect(() => compileFilter({ age: { $gte: 18 } })).not.toThrow()
      expect(() => compileFilter({ age: { $lt: 100 } })).not.toThrow()
      expect(() => compileFilter({ age: { $lte: 100 } })).not.toThrow()
      expect(() => compileFilter({ status: { $in: ['a', 'b'] } })).not.toThrow()
      expect(() => compileFilter({ status: { $nin: ['x', 'y'] } })).not.toThrow()
      expect(() => compileFilter({ active: { $exists: true } })).not.toThrow()
    })
  })

  // Note: EntityNotFoundError and DataCorruptionError tests require Durable Object
  // storage access. Due to vitest-pool-workers isolated storage limitations,
  // we verify the error classes work correctly through unit tests above.
  // The actual integration with RDB is tested indirectly through rdb.test.ts
  // which verifies update() throws when entity doesn't exist.
})
