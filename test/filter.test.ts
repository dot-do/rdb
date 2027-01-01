/**
 * Tests for filter compilation
 * Focus on type safety and proper handling of filter values
 */

import { describe, it, expect } from 'vitest'
import { compileFilter } from '../src/filter'
import { InvalidFilterError } from '../src/errors'
import type { Filter, SqlStorageValue } from '../src/types'

describe('Filter compilation', () => {
  describe('compileFilter()', () => {
    describe('basic filter types', () => {
      it('should handle string equality', () => {
        const filter: Filter = { name: 'Alice' }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.name') = ?")
        expect(result.params).toEqual(['Alice'])
      })

      it('should handle number equality', () => {
        const filter: Filter = { age: 25 }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.age') = ?")
        expect(result.params).toEqual([25])
      })

      it('should handle null equality', () => {
        const filter: Filter = { deletedAt: null }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.deletedAt') IS NULL")
        expect(result.params).toEqual([])
      })

      it('should handle boolean true', () => {
        const filter: Filter = { active: true }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.active') = 1")
        expect(result.params).toEqual([])
      })

      it('should handle boolean false', () => {
        const filter: Filter = { active: false }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.active') = 0")
        expect(result.params).toEqual([])
      })
    })

    describe('filter values are properly typed', () => {
      it('should produce SqlStorageValue[] params for strings', () => {
        const result = compileFilter({ status: 'pending' })
        const params: SqlStorageValue[] = result.params
        expect(params.every((p) => typeof p === 'string' || typeof p === 'number' || p === null)).toBe(true)
      })

      it('should produce SqlStorageValue[] params for numbers', () => {
        const result = compileFilter({ count: 42 })
        const params: SqlStorageValue[] = result.params
        expect(params[0]).toBe(42)
        expect(typeof params[0]).toBe('number')
      })

      it('should produce SqlStorageValue[] params for $in arrays', () => {
        const result = compileFilter({ status: { $in: ['active', 'pending'] } })
        const params: SqlStorageValue[] = result.params
        expect(params).toEqual(['active', 'pending'])
      })

      it('should produce SqlStorageValue[] params for mixed $in arrays', () => {
        const result = compileFilter({ value: { $in: ['text', 123, null] } })
        const params: SqlStorageValue[] = result.params
        expect(params).toEqual(['text', 123, null])
      })
    })

    describe('empty filters', () => {
      it('should handle empty filter object', () => {
        const filter: Filter = {}
        const result = compileFilter(filter)

        expect(result.where).toBe('1=1')
        expect(result.params).toEqual([])
      })

      it('should handle filter with undefined values', () => {
        const filter: Filter = { name: undefined, age: 25 }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.age') = ?")
        expect(result.params).toEqual([25])
      })

      it('should handle filter with all undefined values', () => {
        const filter: Filter = { name: undefined, age: undefined }
        const result = compileFilter(filter)

        expect(result.where).toBe('1=1')
        expect(result.params).toEqual([])
      })
    })

    describe('nested paths', () => {
      it('should handle single-level nested path', () => {
        const filter: Filter = { 'profile.name': 'Alice' }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.profile.name') = ?")
        expect(result.params).toEqual(['Alice'])
      })

      it('should handle multi-level nested path', () => {
        const filter: Filter = { 'user.settings.theme': 'dark' }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.user.settings.theme') = ?")
        expect(result.params).toEqual(['dark'])
      })

      it('should handle nested path with operators', () => {
        const filter: Filter = { 'stats.score': { $gte: 100 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.stats.score') >= ?")
        expect(result.params).toEqual([100])
      })
    })

    describe('all operators', () => {
      it('should handle $eq operator', () => {
        const filter: Filter = { name: { $eq: 'Bob' } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.name') = ?")
        expect(result.params).toEqual(['Bob'])
      })

      it('should handle $ne operator', () => {
        const filter: Filter = { status: { $ne: 'deleted' } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.status') != ?")
        expect(result.params).toEqual(['deleted'])
      })

      it('should handle $gt operator', () => {
        const filter: Filter = { age: { $gt: 18 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.age') > ?")
        expect(result.params).toEqual([18])
      })

      it('should handle $gte operator', () => {
        const filter: Filter = { score: { $gte: 50 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.score') >= ?")
        expect(result.params).toEqual([50])
      })

      it('should handle $lt operator', () => {
        const filter: Filter = { price: { $lt: 100 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.price') < ?")
        expect(result.params).toEqual([100])
      })

      it('should handle $lte operator', () => {
        const filter: Filter = { quantity: { $lte: 10 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.quantity') <= ?")
        expect(result.params).toEqual([10])
      })

      it('should handle $in operator with values', () => {
        const filter: Filter = { status: { $in: ['active', 'pending'] } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.status') IN (?, ?)")
        expect(result.params).toEqual(['active', 'pending'])
      })

      it('should handle $in operator with empty array', () => {
        const filter: Filter = { status: { $in: [] } }
        const result = compileFilter(filter)

        expect(result.where).toBe('0')
        expect(result.params).toEqual([])
      })

      it('should handle $nin operator with values', () => {
        const filter: Filter = { status: { $nin: ['deleted', 'archived'] } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.status') NOT IN (?, ?)")
        expect(result.params).toEqual(['deleted', 'archived'])
      })

      it('should handle $nin operator with empty array', () => {
        const filter: Filter = { status: { $nin: [] } }
        const result = compileFilter(filter)

        expect(result.where).toBe('1')
        expect(result.params).toEqual([])
      })

      it('should handle $regex operator', () => {
        const filter: Filter = { email: { $regex: '@example\\.com$' } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.email') REGEXP ?")
        expect(result.params).toEqual(['@example\\.com$'])
      })

      it('should handle $exists operator with true', () => {
        const filter: Filter = { email: { $exists: true } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.email') IS NOT NULL")
        expect(result.params).toEqual([])
      })

      it('should handle $exists operator with false', () => {
        const filter: Filter = { deletedAt: { $exists: false } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.deletedAt') IS NULL")
        expect(result.params).toEqual([])
      })

      it('should throw InvalidFilterError for unknown operator', () => {
        const filter: Filter = { name: { $unknown: 'value' } }

        expect(() => compileFilter(filter)).toThrow(InvalidFilterError)
        expect(() => compileFilter(filter)).toThrow('Unknown filter operator: $unknown')
      })
    })

    describe('multiple conditions', () => {
      it('should combine multiple field conditions with AND', () => {
        const filter: Filter = { name: 'Alice', age: 25 }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.name') = ? AND json_extract(data, '$.age') = ?")
        expect(result.params).toEqual(['Alice', 25])
      })

      it('should combine multiple operators on same field with AND', () => {
        const filter: Filter = { age: { $gte: 18, $lt: 65 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.age') >= ? AND json_extract(data, '$.age') < ?")
        expect(result.params).toEqual([18, 65])
      })

      it('should handle complex filter with mixed conditions', () => {
        const filter: Filter = {
          status: 'active',
          age: { $gte: 18 },
          role: { $in: ['admin', 'moderator'] },
        }
        const result = compileFilter(filter)

        expect(result.where).toContain("json_extract(data, '$.status') = ?")
        expect(result.where).toContain("json_extract(data, '$.age') >= ?")
        expect(result.where).toContain("json_extract(data, '$.role') IN (?, ?)")
        expect(result.params).toContain('active')
        expect(result.params).toContain(18)
        expect(result.params).toContain('admin')
        expect(result.params).toContain('moderator')
      })
    })

    describe('edge cases', () => {
      it('should handle zero value', () => {
        const filter: Filter = { count: 0 }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.count') = ?")
        expect(result.params).toEqual([0])
      })

      it('should handle empty string', () => {
        const filter: Filter = { name: '' }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.name') = ?")
        expect(result.params).toEqual([''])
      })

      it('should handle negative numbers', () => {
        const filter: Filter = { balance: { $lt: -100 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.balance') < ?")
        expect(result.params).toEqual([-100])
      })

      it('should handle floating point numbers', () => {
        const filter: Filter = { price: { $lte: 19.99 } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.price') <= ?")
        expect(result.params).toEqual([19.99])
      })

      it('should handle special characters in field names', () => {
        const filter: Filter = { 'field_with_underscore': 'value' }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.field_with_underscore') = ?")
        expect(result.params).toEqual(['value'])
      })

      it('should handle $in with single value', () => {
        const filter: Filter = { status: { $in: ['active'] } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.status') IN (?)")
        expect(result.params).toEqual(['active'])
      })

      it('should handle $nin with single value', () => {
        const filter: Filter = { status: { $nin: ['deleted'] } }
        const result = compileFilter(filter)

        expect(result.where).toBe("json_extract(data, '$.status') NOT IN (?)")
        expect(result.params).toEqual(['deleted'])
      })
    })

    describe('type safety', () => {
      it('should ensure params array only contains SqlStorageValue types', () => {
        const filter: Filter = {
          name: 'test',
          count: 42,
          items: { $in: ['a', 'b', 'c'] },
          score: { $gte: 0 },
        }
        const result = compileFilter(filter)

        // Verify all params are valid SqlStorageValue types
        for (const param of result.params) {
          const isValidType =
            typeof param === 'string' || typeof param === 'number' || param === null || param instanceof ArrayBuffer
          expect(isValidType).toBe(true)
        }
      })

      it('should handle string comparison operators', () => {
        const filter: Filter = { date: { $gt: '2024-01-01', $lt: '2024-12-31' } }
        const result = compileFilter(filter)

        expect(result.params).toEqual(['2024-01-01', '2024-12-31'])
        expect(result.params.every((p) => typeof p === 'string')).toBe(true)
      })
    })
  })
})
