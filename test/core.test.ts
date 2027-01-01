/**
 * Tests for core utility functions shared between RDB and RDB_D1
 */

import { describe, it, expect } from 'vitest'
import { generateId, now, validateOrderBy, validateOrder, formatEntity } from '../src/core'
import type { DataRow } from '../src/types'

describe('Core utilities', () => {
  describe('generateId()', () => {
    it('should generate a unique ID', () => {
      const id = generateId()
      expect(id).toBeDefined()
      expect(typeof id).toBe('string')
      expect(id.length).toBeGreaterThan(0)
    })

    it('should include timestamp and random parts separated by underscore', () => {
      const id = generateId()
      const parts = id.split('_')
      expect(parts.length).toBe(2)
      expect(parts[0].length).toBeGreaterThan(0) // timestamp (base36)
      expect(parts[1].length).toBe(6) // random part (6 chars)
    })

    it('should generate different IDs on subsequent calls', () => {
      const ids = new Set<string>()
      for (let i = 0; i < 100; i++) {
        ids.add(generateId())
      }
      // All IDs should be unique
      expect(ids.size).toBe(100)
    })

    it('should have timestamp part that can be decoded', () => {
      const beforeMs = Date.now()
      const id = generateId()
      const afterMs = Date.now()

      const timestampPart = id.split('_')[0]
      const decodedTimestamp = parseInt(timestampPart, 36)

      expect(decodedTimestamp).toBeGreaterThanOrEqual(beforeMs)
      expect(decodedTimestamp).toBeLessThanOrEqual(afterMs)
    })
  })

  describe('now()', () => {
    it('should return a valid ISO timestamp', () => {
      const timestamp = now()
      expect(timestamp).toBeDefined()
      expect(typeof timestamp).toBe('string')

      // Should be valid ISO 8601 format
      const parsed = new Date(timestamp)
      expect(parsed.toISOString()).toBe(timestamp)
    })

    it('should return current time', () => {
      const beforeMs = Date.now()
      const timestamp = now()
      const afterMs = Date.now()

      const timestampMs = new Date(timestamp).getTime()
      expect(timestampMs).toBeGreaterThanOrEqual(beforeMs)
      expect(timestampMs).toBeLessThanOrEqual(afterMs)
    })

    it('should include timezone indicator (Z for UTC)', () => {
      const timestamp = now()
      expect(timestamp.endsWith('Z')).toBe(true)
    })
  })

  describe('validateOrderBy()', () => {
    it('should allow "created_at"', () => {
      expect(validateOrderBy('created_at')).toBe('created_at')
    })

    it('should allow "updated_at"', () => {
      expect(validateOrderBy('updated_at')).toBe('updated_at')
    })

    it('should allow "id"', () => {
      expect(validateOrderBy('id')).toBe('id')
    })

    it('should default to "created_at" for undefined', () => {
      expect(validateOrderBy(undefined)).toBe('created_at')
    })

    it('should default to "created_at" for invalid values', () => {
      expect(validateOrderBy('invalid')).toBe('created_at')
      expect(validateOrderBy('name')).toBe('created_at')
      expect(validateOrderBy('data')).toBe('created_at')
    })

    it('should prevent SQL injection attempts', () => {
      expect(validateOrderBy('id; DROP TABLE _data;')).toBe('created_at')
      expect(validateOrderBy("created_at' OR '1'='1")).toBe('created_at')
      expect(validateOrderBy('1=1--')).toBe('created_at')
    })
  })

  describe('validateOrder()', () => {
    it('should return "ASC" for "asc"', () => {
      expect(validateOrder('asc')).toBe('ASC')
    })

    it('should return "DESC" for "desc"', () => {
      expect(validateOrder('desc')).toBe('DESC')
    })

    it('should default to "DESC" for undefined', () => {
      expect(validateOrder(undefined)).toBe('DESC')
    })

    it('should default to "DESC" for invalid values', () => {
      expect(validateOrder('invalid')).toBe('DESC')
      expect(validateOrder('ASC')).toBe('DESC') // case-sensitive - uppercase not recognized
      expect(validateOrder('')).toBe('DESC')
    })
  })

  describe('formatEntity()', () => {
    it('should transform DataRow to Entity', () => {
      const row: DataRow = {
        id: 'test-id',
        type: 'user',
        data: JSON.stringify({ name: 'Alice', email: 'alice@example.com' }),
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-02T00:00:00.000Z',
      }

      const entity = formatEntity(row)

      expect(entity.id).toBe('test-id')
      expect(entity.type).toBe('user')
      expect(entity.name).toBe('Alice')
      expect(entity.email).toBe('alice@example.com')
      expect(entity._created_at).toBe('2024-01-01T00:00:00.000Z')
      expect(entity._updated_at).toBe('2024-01-02T00:00:00.000Z')
    })

    it('should parse nested JSON data', () => {
      const row: DataRow = {
        id: 'test-id',
        type: 'config',
        data: JSON.stringify({
          settings: { theme: 'dark', notifications: true },
          tags: ['important', 'urgent'],
        }),
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
      }

      const entity = formatEntity(row)

      expect(entity.settings).toEqual({ theme: 'dark', notifications: true })
      expect(entity.tags).toEqual(['important', 'urgent'])
    })

    it('should handle empty data object', () => {
      const row: DataRow = {
        id: 'test-id',
        type: 'empty',
        data: JSON.stringify({}),
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
      }

      const entity = formatEntity(row)

      expect(entity.id).toBe('test-id')
      expect(entity.type).toBe('empty')
      expect(entity._created_at).toBe('2024-01-01T00:00:00.000Z')
      expect(entity._updated_at).toBe('2024-01-01T00:00:00.000Z')
    })

    it('should not override id and type from data', () => {
      const row: DataRow = {
        id: 'real-id',
        type: 'real-type',
        data: JSON.stringify({ id: 'fake-id', type: 'fake-type', name: 'Test' }),
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-01T00:00:00.000Z',
      }

      const entity = formatEntity(row)

      // id and type from the row should take precedence
      expect(entity.id).toBe('real-id')
      expect(entity.type).toBe('real-type')
      expect(entity.name).toBe('Test')
    })
  })

  describe('RDB and RDB_D1 behavioral equivalence', () => {
    // These tests verify that both implementations would use the same utilities
    // and thus produce identical results for core operations

    it('should produce consistent ID format across implementations', () => {
      // Both RDB and RDB_D1 use generateId() for creating entities
      const ids = Array.from({ length: 10 }, () => generateId())

      for (const id of ids) {
        const parts = id.split('_')
        expect(parts.length).toBe(2)
        // Timestamp part should be valid base36
        expect(parseInt(parts[0], 36)).not.toBeNaN()
        // Random part should be 6 characters
        expect(parts[1].length).toBe(6)
      }
    })

    it('should produce consistent timestamp format across implementations', () => {
      // Both RDB and RDB_D1 use now() for timestamps
      const timestamp = now()

      // ISO 8601 format check
      expect(timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    })

    it('should apply same orderBy validation across implementations', () => {
      // Both RDB and RDB_D1 validate orderBy the same way
      const validColumns = ['created_at', 'updated_at', 'id']
      const invalidColumns = ['name', 'data', 'type', 'sql_injection']

      for (const col of validColumns) {
        expect(validateOrderBy(col)).toBe(col)
      }

      for (const col of invalidColumns) {
        expect(validateOrderBy(col)).toBe('created_at')
      }
    })

    it('should apply same order validation across implementations', () => {
      // Both RDB and RDB_D1 validate order the same way
      expect(validateOrder('asc')).toBe('ASC')
      expect(validateOrder('desc')).toBe('DESC')
      expect(validateOrder(undefined)).toBe('DESC')
    })

    it('should format entities identically across implementations', () => {
      // Both RDB and RDB_D1 format entities the same way
      const row: DataRow = {
        id: 'shared-id',
        type: 'shared-type',
        data: JSON.stringify({ value: 42 }),
        created_at: '2024-01-01T00:00:00.000Z',
        updated_at: '2024-01-02T00:00:00.000Z',
      }

      const entity = formatEntity(row)

      expect(entity).toEqual({
        id: 'shared-id',
        type: 'shared-type',
        value: 42,
        _created_at: '2024-01-01T00:00:00.000Z',
        _updated_at: '2024-01-02T00:00:00.000Z',
      })
    })
  })
})
