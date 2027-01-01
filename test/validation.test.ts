/**
 * Validation tests for @dotdo/rdb
 *
 * Tests input validation for type names, entity IDs, relation names,
 * filter operators, and SQL injection prevention.
 */

import { describe, it, expect } from 'vitest'
import {
  validateTypeName,
  validateEntityId,
  validateRelationName,
  validateFilterOperator,
  validateFilterValue,
  ValidationError,
  VALID_OPERATORS,
} from '../src/validation'

describe('Validation', () => {
  describe('validateTypeName', () => {
    it('should accept valid type names', () => {
      expect(() => validateTypeName('user')).not.toThrow()
      expect(() => validateTypeName('User')).not.toThrow()
      expect(() => validateTypeName('user_profile')).not.toThrow()
      expect(() => validateTypeName('User123')).not.toThrow()
      expect(() => validateTypeName('a')).not.toThrow()
      expect(() => validateTypeName('_private')).not.toThrow()
    })

    it('should reject empty strings', () => {
      expect(() => validateTypeName('')).toThrow(ValidationError)
      expect(() => validateTypeName('')).toThrow('Type name cannot be empty')
    })

    it('should reject null and undefined', () => {
      expect(() => validateTypeName(null as unknown as string)).toThrow(ValidationError)
      expect(() => validateTypeName(undefined as unknown as string)).toThrow(ValidationError)
    })

    it('should reject type names exceeding max length', () => {
      const longName = 'a'.repeat(65)
      expect(() => validateTypeName(longName)).toThrow(ValidationError)
      expect(() => validateTypeName(longName)).toThrow('Type name exceeds maximum length of 64 characters')
    })

    it('should accept type names at max length', () => {
      const maxLengthName = 'a'.repeat(64)
      expect(() => validateTypeName(maxLengthName)).not.toThrow()
    })

    it('should reject type names with special characters', () => {
      expect(() => validateTypeName('user-profile')).toThrow(ValidationError)
      expect(() => validateTypeName('user.profile')).toThrow(ValidationError)
      expect(() => validateTypeName('user profile')).toThrow(ValidationError)
      expect(() => validateTypeName('user/profile')).toThrow(ValidationError)
      expect(() => validateTypeName('user@profile')).toThrow(ValidationError)
      expect(() => validateTypeName('user!name')).toThrow(ValidationError)
    })

    it('should reject type names with path traversal patterns', () => {
      expect(() => validateTypeName('..')).toThrow(ValidationError)
      expect(() => validateTypeName('../etc')).toThrow(ValidationError)
    })

    it('should reject type names starting with numbers', () => {
      expect(() => validateTypeName('123user')).toThrow(ValidationError)
    })
  })

  describe('validateEntityId', () => {
    it('should accept valid entity IDs', () => {
      expect(() => validateEntityId('abc123')).not.toThrow()
      expect(() => validateEntityId('user_123')).not.toThrow()
      expect(() => validateEntityId('a-b-c')).not.toThrow()
      expect(() => validateEntityId('ABC-123')).not.toThrow()
      expect(() => validateEntityId('lxyz_abc123')).not.toThrow()
    })

    it('should reject empty strings', () => {
      expect(() => validateEntityId('')).toThrow(ValidationError)
      expect(() => validateEntityId('')).toThrow('Entity ID cannot be empty')
    })

    it('should reject null and undefined', () => {
      expect(() => validateEntityId(null as unknown as string)).toThrow(ValidationError)
      expect(() => validateEntityId(undefined as unknown as string)).toThrow(ValidationError)
    })

    it('should reject entity IDs exceeding max length', () => {
      const longId = 'a'.repeat(257)
      expect(() => validateEntityId(longId)).toThrow(ValidationError)
      expect(() => validateEntityId(longId)).toThrow('Entity ID exceeds maximum length of 256 characters')
    })

    it('should accept entity IDs at max length', () => {
      const maxLengthId = 'a'.repeat(256)
      expect(() => validateEntityId(maxLengthId)).not.toThrow()
    })

    it('should reject entity IDs with path traversal patterns', () => {
      expect(() => validateEntityId('..')).toThrow(ValidationError)
      expect(() => validateEntityId('../..')).toThrow(ValidationError)
      expect(() => validateEntityId('foo/../bar')).toThrow(ValidationError)
      expect(() => validateEntityId('..\\etc')).toThrow(ValidationError)
    })

    it('should reject entity IDs with dangerous special characters', () => {
      expect(() => validateEntityId('user/123')).toThrow(ValidationError)
      expect(() => validateEntityId('user\\123')).toThrow(ValidationError)
      expect(() => validateEntityId('user<script>')).toThrow(ValidationError)
      expect(() => validateEntityId('user;DROP TABLE')).toThrow(ValidationError)
      expect(() => validateEntityId("user'OR'1'='1")).toThrow(ValidationError)
      expect(() => validateEntityId('user"test')).toThrow(ValidationError)
    })

    it('should reject entity IDs with null bytes', () => {
      expect(() => validateEntityId('user\x00123')).toThrow(ValidationError)
    })

    it('should reject entity IDs with control characters', () => {
      expect(() => validateEntityId('user\n123')).toThrow(ValidationError)
      expect(() => validateEntityId('user\r123')).toThrow(ValidationError)
      expect(() => validateEntityId('user\t123')).toThrow(ValidationError)
    })
  })

  describe('validateRelationName', () => {
    it('should accept valid relation names', () => {
      expect(() => validateRelationName('authored')).not.toThrow()
      expect(() => validateRelationName('has_member')).not.toThrow()
      expect(() => validateRelationName('BELONGS_TO')).not.toThrow()
      expect(() => validateRelationName('member_of_123')).not.toThrow()
    })

    it('should reject empty strings', () => {
      expect(() => validateRelationName('')).toThrow(ValidationError)
      expect(() => validateRelationName('')).toThrow('Relation name cannot be empty')
    })

    it('should reject null and undefined', () => {
      expect(() => validateRelationName(null as unknown as string)).toThrow(ValidationError)
      expect(() => validateRelationName(undefined as unknown as string)).toThrow(ValidationError)
    })

    it('should reject relation names with special characters', () => {
      expect(() => validateRelationName('has-member')).toThrow(ValidationError)
      expect(() => validateRelationName('has.member')).toThrow(ValidationError)
      expect(() => validateRelationName('has member')).toThrow(ValidationError)
      expect(() => validateRelationName('has/member')).toThrow(ValidationError)
    })

    it('should reject relation names exceeding max length', () => {
      const longName = 'a'.repeat(65)
      expect(() => validateRelationName(longName)).toThrow(ValidationError)
      expect(() => validateRelationName(longName)).toThrow('Relation name exceeds maximum length of 64 characters')
    })

    it('should reject relation names starting with numbers', () => {
      expect(() => validateRelationName('123relation')).toThrow(ValidationError)
    })
  })

  describe('validateFilterOperator', () => {
    it('should accept valid operators', () => {
      for (const op of VALID_OPERATORS) {
        expect(() => validateFilterOperator(op)).not.toThrow()
      }
    })

    it('should accept all MongoDB-style operators', () => {
      expect(() => validateFilterOperator('$eq')).not.toThrow()
      expect(() => validateFilterOperator('$ne')).not.toThrow()
      expect(() => validateFilterOperator('$gt')).not.toThrow()
      expect(() => validateFilterOperator('$gte')).not.toThrow()
      expect(() => validateFilterOperator('$lt')).not.toThrow()
      expect(() => validateFilterOperator('$lte')).not.toThrow()
      expect(() => validateFilterOperator('$in')).not.toThrow()
      expect(() => validateFilterOperator('$nin')).not.toThrow()
      expect(() => validateFilterOperator('$regex')).not.toThrow()
      expect(() => validateFilterOperator('$exists')).not.toThrow()
    })

    it('should reject unknown operators', () => {
      expect(() => validateFilterOperator('$unknown')).toThrow(ValidationError)
      expect(() => validateFilterOperator('$match')).toThrow(ValidationError)
      expect(() => validateFilterOperator('$where')).toThrow(ValidationError)
      expect(() => validateFilterOperator('eq')).toThrow(ValidationError)
    })

    it('should reject empty strings', () => {
      expect(() => validateFilterOperator('')).toThrow(ValidationError)
    })

    it('should reject null and undefined', () => {
      expect(() => validateFilterOperator(null as unknown as string)).toThrow(ValidationError)
      expect(() => validateFilterOperator(undefined as unknown as string)).toThrow(ValidationError)
    })
  })

  describe('validateFilterValue', () => {
    it('should accept primitive values', () => {
      expect(() => validateFilterValue('hello')).not.toThrow()
      expect(() => validateFilterValue(123)).not.toThrow()
      expect(() => validateFilterValue(true)).not.toThrow()
      expect(() => validateFilterValue(false)).not.toThrow()
      expect(() => validateFilterValue(null)).not.toThrow()
    })

    it('should accept arrays for $in/$nin operators', () => {
      expect(() => validateFilterValue(['a', 'b', 'c'])).not.toThrow()
      expect(() => validateFilterValue([1, 2, 3])).not.toThrow()
    })

    it('should reject SQL injection attempts in string values', () => {
      expect(() => validateFilterValue("'; DROP TABLE _data; --")).toThrow(ValidationError)
      expect(() => validateFilterValue("1' OR '1'='1")).toThrow(ValidationError)
      expect(() => validateFilterValue('1; DELETE FROM _data')).toThrow(ValidationError)
      expect(() => validateFilterValue("' UNION SELECT * FROM _data --")).toThrow(ValidationError)
    })

    it('should reject values with dangerous patterns', () => {
      expect(() => validateFilterValue('--comment')).toThrow(ValidationError)
      expect(() => validateFilterValue('/*comment*/')).toThrow(ValidationError)
    })

    it('should allow legitimate values that look similar to SQL', () => {
      expect(() => validateFilterValue('John Smith')).not.toThrow()
      expect(() => validateFilterValue("It's a test")).not.toThrow() // Single apostrophe is fine
      expect(() => validateFilterValue('user@example.com')).not.toThrow()
      expect(() => validateFilterValue('SELECT Model XYZ')).not.toThrow() // Word SELECT is fine in normal context
    })

    it('should reject undefined values', () => {
      expect(() => validateFilterValue(undefined)).toThrow(ValidationError)
    })

    it('should reject functions', () => {
      expect(() => validateFilterValue(() => {})).toThrow(ValidationError)
    })

    it('should reject complex nested objects (depth limit)', () => {
      const deeplyNested: Record<string, unknown> = {}
      let current = deeplyNested
      for (let i = 0; i < 20; i++) {
        current.nested = {}
        current = current.nested as Record<string, unknown>
      }
      expect(() => validateFilterValue(deeplyNested)).toThrow(ValidationError)
    })
  })

  describe('ValidationError', () => {
    it('should be an instance of Error', () => {
      const error = new ValidationError('test message')
      expect(error).toBeInstanceOf(Error)
      expect(error).toBeInstanceOf(ValidationError)
    })

    it('should have the correct name', () => {
      const error = new ValidationError('test message')
      expect(error.name).toBe('ValidationError')
    })

    it('should have the correct message', () => {
      const error = new ValidationError('test message')
      expect(error.message).toBe('test message')
    })

    it('should include field name when provided', () => {
      const error = new ValidationError('invalid value', 'username')
      expect(error.field).toBe('username')
    })
  })
})
