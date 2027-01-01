import { describe, it, expect, beforeEach } from 'vitest'
import { env } from 'cloudflare:test'
import type { RDBObject } from '../src/worker'

declare module 'cloudflare:test' {
  interface ProvidedEnv {
    RDB: DurableObjectNamespace<RDBObject>
  }
}

describe('RDB Edge Cases', () => {
  let db: DurableObjectStub<RDBObject>

  beforeEach(() => {
    const id = env.RDB.idFromName('test-edge-cases')
    db = env.RDB.get(id)
  })

  describe('NULL and empty values', () => {
    it('should handle NULL values in entity data', async () => {
      const entity = await db.create('user', { name: null, email: 'test@example.com' })

      expect(entity.name).toBeNull()
      expect(entity.email).toBe('test@example.com')

      const fetched = await db.get('user', entity.id)
      expect(fetched?.name).toBeNull()
    })

    it('should handle empty string fields', async () => {
      const entity = await db.create('user', { name: '', email: '' })

      expect(entity.name).toBe('')
      expect(entity.email).toBe('')

      const fetched = await db.get('user', entity.id)
      expect(fetched?.name).toBe('')
    })

    it('should search for NULL values with $exists', async () => {
      await db.create('item', { name: 'has-value', optional: 'exists' }, 'item-1')
      await db.create('item', { name: 'no-optional' }, 'item-2')
      await db.create('item', { name: 'explicit-null', optional: null }, 'item-3')

      // Find items where optional field exists (not null)
      const hasOptional = await db.search('item', { optional: { $exists: true } })
      expect(hasOptional.length).toBe(1)
      expect(hasOptional[0].name).toBe('has-value')

      // Find items where optional field doesn't exist or is null
      const noOptional = await db.search('item', { optional: { $exists: false } })
      expect(noOptional.length).toBe(2)
    })

    it('should distinguish between NULL and empty string in search', async () => {
      await db.create('item', { name: null }, 'item-null')
      await db.create('item', { name: '' }, 'item-empty')
      await db.create('item', { name: 'value' }, 'item-value')

      const nullResults = await db.search('item', { name: null })
      expect(nullResults.length).toBe(1)
      expect(nullResults[0].id).toBe('item-null')

      const emptyResults = await db.search('item', { name: '' })
      expect(emptyResults.length).toBe(1)
      expect(emptyResults[0].id).toBe('item-empty')
    })
  })

  describe('Large values', () => {
    it('should handle 1MB+ data field', async () => {
      // Create a ~1MB string
      const largeString = 'x'.repeat(1024 * 1024)
      const entity = await db.create('document', { content: largeString })

      expect(entity.content).toBe(largeString)

      const fetched = await db.get('document', entity.id)
      expect(fetched?.content).toBe(largeString)
    })

    it('should handle deeply nested objects', async () => {
      const deepObject = {
        level1: {
          level2: {
            level3: {
              level4: {
                level5: {
                  value: 'deep',
                },
              },
            },
          },
        },
      }

      const entity = await db.create('nested', { data: deepObject })
      const fetched = await db.get('nested', entity.id)
      expect(fetched?.data).toEqual(deepObject)
    })

    it('should handle large arrays', async () => {
      const largeArray = Array.from({ length: 10000 }, (_, i) => ({ index: i, value: `item-${i}` }))
      const entity = await db.create('array_test', { items: largeArray })

      const fetched = await db.get('array_test', entity.id)
      expect(fetched?.items).toEqual(largeArray)
    })
  })

  describe('Entity IDs', () => {
    // Note: Entity IDs are validated to contain only alphanumeric + underscore + hyphen
    // Special characters like quotes, newlines, and unicode are rejected for security

    it('should handle hyphens and underscores in IDs', async () => {
      const id = 'my-entity_id-123'
      const entity = await db.create('user', { name: 'Test' }, id)

      expect(entity.id).toBe(id)

      const fetched = await db.get('user', id)
      expect(fetched?.id).toBe(id)
    })

    it('should handle numeric IDs', async () => {
      const id = '12345'
      const entity = await db.create('user', { name: 'Test' }, id)

      expect(entity.id).toBe(id)

      const fetched = await db.get('user', id)
      expect(fetched?.id).toBe(id)
    })

    it('should handle mixed case IDs', async () => {
      const id = 'MyEntity-ID_v2'
      const entity = await db.create('user', { name: 'Test' }, id)

      expect(entity.id).toBe(id)

      const fetched = await db.get('user', id)
      expect(fetched?.id).toBe(id)
    })
  })

  describe('Special characters in data values', () => {
    it('should handle quotes in data values', async () => {
      const entity = await db.create('user', { name: 'John "The Legend" Doe' })

      const fetched = await db.get('user', entity.id)
      expect(fetched?.name).toBe('John "The Legend" Doe')
    })

    it('should handle backslashes in data values', async () => {
      const entity = await db.create('path', { value: 'C:\\Users\\test\\file.txt' })

      const fetched = await db.get('path', entity.id)
      expect(fetched?.value).toBe('C:\\Users\\test\\file.txt')
    })

    it('should handle unicode in data values', async () => {
      const entity = await db.create('text', {
        greeting: '\u4F60\u597D\u4E16\u754C',
        emoji: '\u{1F600}\u{1F4BB}\u{1F680}',
        accents: '\u00E9\u00E8\u00EA\u00EB',
      })

      const fetched = await db.get('text', entity.id)
      expect(fetched?.greeting).toBe('\u4F60\u597D\u4E16\u754C')
      expect(fetched?.emoji).toBe('\u{1F600}\u{1F4BB}\u{1F680}')
      expect(fetched?.accents).toBe('\u00E9\u00E8\u00EA\u00EB')
    })

    it('should handle newlines and tabs in data values', async () => {
      const entity = await db.create('text', {
        multiline: 'line1\nline2\nline3',
        tabbed: 'col1\tcol2\tcol3',
      })

      const fetched = await db.get('text', entity.id)
      expect(fetched?.multiline).toBe('line1\nline2\nline3')
      expect(fetched?.tabbed).toBe('col1\tcol2\tcol3')
    })

    it('should handle JSON-like strings in data', async () => {
      const jsonString = '{"nested": "json", "array": [1,2,3]}'
      const entity = await db.create('config', { raw: jsonString })

      const fetched = await db.get('config', entity.id)
      expect(fetched?.raw).toBe(jsonString)
      expect(typeof fetched?.raw).toBe('string')
    })

    it('should search for values with special characters', async () => {
      await db.create('user', { name: 'John "Test" Doe' }, 'user-1')
      await db.create('user', { name: 'Jane Doe' }, 'user-2')

      const results = await db.search('user', { name: 'John "Test" Doe' })
      expect(results.length).toBe(1)
      expect(results[0].id).toBe('user-1')
    })
  })

  describe('Circular relationships', () => {
    it('should handle circular relationships: A -> B -> C -> A', async () => {
      await db.create('node', { name: 'A' }, 'node-a')
      await db.create('node', { name: 'B' }, 'node-b')
      await db.create('node', { name: 'C' }, 'node-c')

      await db.relate('node', 'node-a', 'connects', 'node', 'node-b')
      await db.relate('node', 'node-b', 'connects', 'node', 'node-c')
      await db.relate('node', 'node-c', 'connects', 'node', 'node-a')

      // Traverse should not infinite loop - it should stop at visited nodes
      const result = await db.traverse('node', 'node-a', ['connects', 'connects', 'connects'])
      // Should get B at depth 1, C at depth 2, and A would be skipped at depth 3 because it's the start
      expect(result.length).toBeLessThanOrEqual(2)
    })

    it('should handle traversal with maxDepth on circular graph', async () => {
      await db.create('node', { name: 'A' }, 'circ-a')
      await db.create('node', { name: 'B' }, 'circ-b')
      await db.create('node', { name: 'C' }, 'circ-c')

      await db.relate('node', 'circ-a', 'next', 'node', 'circ-b')
      await db.relate('node', 'circ-b', 'next', 'node', 'circ-c')
      await db.relate('node', 'circ-c', 'next', 'node', 'circ-a')

      const depth1 = await db.traverse('node', 'circ-a', ['next'], { maxDepth: 1 })
      expect(depth1.length).toBe(1)
      expect(depth1[0].name).toBe('B')

      const depth2 = await db.traverse('node', 'circ-a', ['next', 'next'], { maxDepth: 2 })
      expect(depth2.length).toBe(1)
      expect(depth2[0].name).toBe('C')
    })
  })

  describe('Self-references', () => {
    it('should handle self-referencing relationships: A -> A', async () => {
      await db.create('node', { name: 'Self' }, 'self-node')

      await db.relate('node', 'self-node', 'references', 'node', 'self-node')

      const related = await db.related('node', 'self-node', 'references', { direction: 'outgoing' })
      expect(related.length).toBe(1)
      expect(related[0].id).toBe('self-node')
    })

    it('should handle self-reference in traversal', async () => {
      await db.create('node', { name: 'Loop' }, 'loop-node')
      await db.relate('node', 'loop-node', 'loops', 'node', 'loop-node')

      // Traversal should not infinite loop
      const result = await db.traverse('node', 'loop-node', ['loops', 'loops', 'loops'])
      // Should return empty because we start at loop-node and it's already visited
      expect(result.length).toBe(0)
    })
  })

  describe('Concurrent operations', () => {
    // Note: Tests that throw errors have issues with vitest-pool-workers isolated storage
    // The create method correctly throws UNIQUE constraint error for duplicate IDs
    // See: https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/#isolated-storage

    it('should handle sequential updates', async () => {
      const entity = await db.create('counter', { value: 0 }, 'race-counter')

      // Sequential updates should work
      await db.update('counter', entity.id, { value: 1 })
      await db.update('counter', entity.id, { value: 2 })

      const final = await db.get('counter', entity.id)
      expect(final?.value).toBe(2)
    })
  })

  describe('Idempotent operations', () => {
    it('should be idempotent when deleting entity that does not exist', async () => {
      // Should not throw - delete of non-existent entity is idempotent
      await expect(db.delete('user', 'non-existent-id')).resolves.not.toThrow()

      // Can be called multiple times without error
      await db.delete('user', 'non-existent-id')
      await db.delete('user', 'non-existent-id')
    })

    it('should be idempotent when unrelating non-existent relationship', async () => {
      await db.create('user', { name: 'Test' }, 'unrel-user')

      // Should not throw
      await expect(
        db.unrelate('user', 'unrel-user', 'follows', 'user', 'non-existent')
      ).resolves.not.toThrow()
    })

    it('should replace relationship when called twice with same IDs', async () => {
      await db.create('user', { name: 'A' }, 'rel-a')
      await db.create('user', { name: 'B' }, 'rel-b')

      // Create relationship twice - should not create duplicates
      await db.relate('user', 'rel-a', 'follows', 'user', 'rel-b', { score: 1 })
      await db.relate('user', 'rel-a', 'follows', 'user', 'rel-b', { score: 2 })

      const related = await db.related('user', 'rel-a', 'follows')
      expect(related.length).toBe(1)
    })
  })

  describe('Empty array operators', () => {
    beforeEach(async () => {
      await db.create('item', { category: 'electronics', price: 100 }, 'empty-test-1')
      await db.create('item', { category: 'clothing', price: 50 }, 'empty-test-2')
      await db.create('item', { category: 'books', price: 25 }, 'empty-test-3')
    })

    it('should return nothing with empty $in array', async () => {
      const results = await db.search('item', { category: { $in: [] } })
      expect(results.length).toBe(0)
    })

    it('should return everything with empty $nin array', async () => {
      const results = await db.search('item', { category: { $nin: [] } })
      expect(results.length).toBe(3)
    })

    it('should combine empty $in with other filters', async () => {
      const results = await db.search('item', {
        category: { $in: [] },
        price: { $gt: 0 },
      })
      expect(results.length).toBe(0)
    })

    it('should combine empty $nin with other filters', async () => {
      const results = await db.search('item', {
        category: { $nin: [] },
        price: { $gt: 30 },
      })
      expect(results.length).toBe(2)
    })
  })

  describe('Edge cases in list/search options', () => {
    beforeEach(async () => {
      for (let i = 0; i < 5; i++) {
        await db.create('page', { index: i }, `page-${i}`)
      }
    })

    it('should handle limit of 0', async () => {
      const results = await db.list('page', { limit: 0 })
      expect(results.length).toBe(0)
    })

    it('should handle offset beyond result count', async () => {
      const results = await db.list('page', { offset: 100 })
      expect(results.length).toBe(0)
    })

    it('should handle negative values gracefully', async () => {
      // SQLite may handle this differently, but should not crash
      const results = await db.list('page', { limit: -1, offset: -1 })
      // Behavior is implementation-dependent, just verify no crash
      expect(Array.isArray(results)).toBe(true)
    })
  })

  describe('Type and field edge cases', () => {
    it('should handle entity type with underscores', async () => {
      // Note: Type names must be alphanumeric + underscore only (no hyphens)
      const type = 'user_profile_v2'
      const entity = await db.create(type, { name: 'Test' })

      expect(entity.type).toBe(type)

      const fetched = await db.get(type, entity.id)
      expect(fetched?.type).toBe(type)
    })

    it('should handle boolean values', async () => {
      const entity = await db.create('settings', {
        enabled: true,
        disabled: false,
      })

      const fetched = await db.get('settings', entity.id)
      expect(fetched?.enabled).toBe(true)
      expect(fetched?.disabled).toBe(false)
    })

    it('should handle numeric edge cases', async () => {
      const entity = await db.create('numbers', {
        zero: 0,
        negative: -42,
        float: 3.14159,
        scientific: 1e10,
        maxSafe: Number.MAX_SAFE_INTEGER,
        minSafe: Number.MIN_SAFE_INTEGER,
      })

      const fetched = await db.get('numbers', entity.id)
      expect(fetched?.zero).toBe(0)
      expect(fetched?.negative).toBe(-42)
      expect(fetched?.float).toBe(3.14159)
      expect(fetched?.scientific).toBe(1e10)
      expect(fetched?.maxSafe).toBe(Number.MAX_SAFE_INTEGER)
      expect(fetched?.minSafe).toBe(Number.MIN_SAFE_INTEGER)
    })

    it('should handle search with boolean filter', async () => {
      await db.create('feature', { name: 'enabled', active: true }, 'feat-1')
      await db.create('feature', { name: 'disabled', active: false }, 'feat-2')

      const activeResults = await db.search('feature', { active: true })
      expect(activeResults.length).toBe(1)
      expect(activeResults[0].name).toBe('enabled')

      const inactiveResults = await db.search('feature', { active: false })
      expect(inactiveResults.length).toBe(1)
      expect(inactiveResults[0].name).toBe('disabled')
    })

    it('should handle search with numeric filter', async () => {
      await db.create('product', { name: 'cheap', price: 0 }, 'prod-1')
      await db.create('product', { name: 'free', price: 0 }, 'prod-2')

      const zeroPrice = await db.search('product', { price: 0 })
      expect(zeroPrice.length).toBe(2)
    })
  })

  describe('Relationship edge cases', () => {
    it('should handle relation type with underscores', async () => {
      // Note: Relation names must be alphanumeric + underscore only (no hyphens)
      await db.create('entity', { name: 'A' }, 'rel-ent-a')
      await db.create('entity', { name: 'B' }, 'rel-ent-b')

      const relationType = 'has_child_v2'
      await db.relate('entity', 'rel-ent-a', relationType, 'entity', 'rel-ent-b')

      const related = await db.related('entity', 'rel-ent-a', relationType)
      expect(related.length).toBe(1)
    })

    it('should handle related query on entity with no relationships', async () => {
      await db.create('lonely', { name: 'Alone' }, 'lonely-entity')

      const related = await db.related('lonely', 'lonely-entity', 'knows')
      expect(related.length).toBe(0)
    })

    it('should handle traverse on non-existent entity', async () => {
      const result = await db.traverse('ghost', 'non-existent', ['connects'])
      expect(result.length).toBe(0)
    })

    it('should handle traverse with empty relations array', async () => {
      await db.create('node', { name: 'Start' }, 'traverse-start')

      const result = await db.traverse('node', 'traverse-start', [])
      expect(result.length).toBe(0)
    })
  })

  describe('Update edge cases', () => {
    it('should handle update that sets field to null', async () => {
      const entity = await db.create('user', { name: 'Test', email: 'test@example.com' })

      const updated = await db.update('user', entity.id, { email: null })
      expect(updated.email).toBeNull()
      expect(updated.name).toBe('Test')

      const fetched = await db.get('user', entity.id)
      expect(fetched?.email).toBeNull()
    })

    it('should handle update with empty object', async () => {
      const entity = await db.create('user', { name: 'Test' })
      const originalUpdatedAt = entity._updated_at

      // Small delay to ensure timestamp changes
      await new Promise((resolve) => setTimeout(resolve, 10))

      const updated = await db.update('user', entity.id, {})
      expect(updated.name).toBe('Test')
      expect(updated._updated_at).not.toBe(originalUpdatedAt)
    })

    // Note: Tests that throw errors have issues with vitest-pool-workers isolated storage
    // The update method correctly throws "Entity not found" for non-existent entities
  })
})
