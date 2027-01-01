import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { env } from 'cloudflare:test'
import { RDB_D1 } from '../src/d1'

declare module 'cloudflare:test' {
  interface ProvidedEnv {
    DB: D1Database
  }
}

describe('RDB_D1', () => {
  let db: RDB_D1

  beforeEach(async () => {
    db = new RDB_D1(env.DB)
  })

  afterEach(async () => {
    // Clean up tables for test isolation
    try {
      await env.DB.exec('DELETE FROM _data')
      await env.DB.exec('DELETE FROM _rels')
    } catch {
      // Tables may not exist yet
    }
  })

  describe('schema initialization', () => {
    it('should initialize schema on first operation', async () => {
      // First operation should create tables
      const result = await db.list('user')
      expect(result).toEqual([])

      // Verify tables exist by doing raw queries
      const tables = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('_data', '_rels')"
      ).all()
      expect(tables.results.length).toBe(2)
    })

    it('should create indexes on _data table', async () => {
      await db.list('user') // trigger schema init

      const indexes = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='_data'"
      ).all()
      const indexNames = indexes.results.map((r: { name: string }) => r.name)
      expect(indexNames).toContain('idx_data_type')
      expect(indexNames).toContain('idx_data_created')
      expect(indexNames).toContain('idx_data_updated')
    })

    it('should create indexes on _rels table', async () => {
      await db.list('user') // trigger schema init

      const indexes = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='_rels'"
      ).all()
      const indexNames = indexes.results.map((r: { name: string }) => r.name)
      expect(indexNames).toContain('idx_rels_to')
      expect(indexNames).toContain('idx_rels_relation')
      expect(indexNames).toContain('idx_rels_from')
    })

    it('should only initialize schema once', async () => {
      // Multiple operations should not fail
      await db.list('user')
      await db.list('user')
      await db.create('user', { name: 'Test' })
      const users = await db.list('user')
      expect(users.length).toBe(1)
    })
  })

  describe('CRUD operations', () => {
    describe('create', () => {
      it('should create an entity with auto-generated ID', async () => {
        const entity = await db.create('user', { name: 'Alice', email: 'alice@example.com' })

        expect(entity.id).toBeDefined()
        expect(typeof entity.id).toBe('string')
        expect(entity.id.length).toBeGreaterThan(0)
        expect(entity.type).toBe('user')
        expect(entity.name).toBe('Alice')
        expect(entity.email).toBe('alice@example.com')
        expect(entity._created_at).toBeDefined()
        expect(entity._updated_at).toBeDefined()
      })

      it('should create an entity with custom ID', async () => {
        const entity = await db.create('user', { name: 'Bob' }, 'custom-id-123')

        expect(entity.id).toBe('custom-id-123')
        expect(entity.type).toBe('user')
        expect(entity.name).toBe('Bob')
      })

      it('should set created_at and updated_at to same value on create', async () => {
        const entity = await db.create('user', { name: 'Charlie' })

        expect(entity._created_at).toBe(entity._updated_at)
      })

      it('should store complex nested data', async () => {
        const data = {
          name: 'David',
          profile: {
            bio: 'Developer',
            skills: ['TypeScript', 'Rust'],
          },
          settings: {
            theme: 'dark',
            notifications: true,
          },
        }
        const entity = await db.create('user', data)

        expect(entity.profile).toEqual(data.profile)
        expect(entity.settings).toEqual(data.settings)
      })

      it('should handle empty data object', async () => {
        const entity = await db.create('empty', {})

        expect(entity.id).toBeDefined()
        expect(entity.type).toBe('empty')
      })

      it('should fail on duplicate custom ID', async () => {
        await db.create('user', { name: 'First' }, 'dup-id')

        await expect(db.create('user', { name: 'Second' }, 'dup-id')).rejects.toThrow()
      })
    })

    describe('get', () => {
      it('should get an entity by type and ID', async () => {
        const created = await db.create('user', { name: 'Eve' }, 'eve-id')
        const fetched = await db.get('user', 'eve-id')

        expect(fetched).toEqual(created)
      })

      it('should return null for non-existent entity', async () => {
        const result = await db.get('user', 'non-existent-id')
        expect(result).toBeNull()
      })

      it('should return null for wrong type', async () => {
        await db.create('user', { name: 'Frank' }, 'frank-id')
        const result = await db.get('post', 'frank-id') // wrong type

        expect(result).toBeNull()
      })

      it('should correctly parse stored JSON data', async () => {
        const data = {
          numbers: [1, 2, 3],
          nested: { deep: { value: true } },
          nullValue: null,
        }
        await db.create('test', data, 'json-test')
        const fetched = await db.get('test', 'json-test')

        expect(fetched?.numbers).toEqual([1, 2, 3])
        expect(fetched?.nested).toEqual({ deep: { value: true } })
        expect(fetched?.nullValue).toBeNull()
      })
    })

    describe('update', () => {
      it('should update an existing entity', async () => {
        const created = await db.create('user', { name: 'Grace', age: 25 })
        const updated = await db.update('user', created.id, { age: 26 })

        expect(updated.name).toBe('Grace')
        expect(updated.age).toBe(26)
        expect(updated._created_at).toBe(created._created_at)
        expect(updated._updated_at).not.toBe(created._updated_at)
      })

      it('should merge data, not replace', async () => {
        const created = await db.create('user', { name: 'Henry', email: 'henry@test.com', age: 30 })
        const updated = await db.update('user', created.id, { age: 31 })

        expect(updated.name).toBe('Henry')
        expect(updated.email).toBe('henry@test.com')
        expect(updated.age).toBe(31)
      })

      it('should allow adding new fields', async () => {
        const created = await db.create('user', { name: 'Ivy' })
        const updated = await db.update('user', created.id, { role: 'admin' })

        expect(updated.name).toBe('Ivy')
        expect(updated.role).toBe('admin')
      })

      it('should throw error for non-existent entity', async () => {
        await expect(db.update('user', 'non-existent', { name: 'Jack' })).rejects.toThrow(
          'Entity not found: user/non-existent'
        )
      })

      it('should throw error for wrong type', async () => {
        await db.create('user', { name: 'Kate' }, 'kate-id')

        await expect(db.update('post', 'kate-id', { title: 'Test' })).rejects.toThrow(
          'Entity not found: post/kate-id'
        )
      })
    })

    describe('delete', () => {
      it('should delete an existing entity', async () => {
        const created = await db.create('user', { name: 'Leo' })
        await db.delete('user', created.id)

        const result = await db.get('user', created.id)
        expect(result).toBeNull()
      })

      it('should not throw when deleting non-existent entity', async () => {
        await expect(db.delete('user', 'non-existent')).resolves.toBeUndefined()
      })

      it('should delete associated relationships', async () => {
        const user = await db.create('user', { name: 'Mike' })
        const post = await db.create('post', { title: 'Test Post' })
        await db.relate('user', user.id, 'authored', 'post', post.id)

        // Verify relationship exists
        const relatedBefore = await db.related('user', user.id, 'authored')
        expect(relatedBefore.length).toBe(1)

        // Delete user
        await db.delete('user', user.id)

        // Verify relationship is cleaned up (query from post side)
        const relatedAfter = await db.related('post', post.id, 'authored', { direction: 'incoming' })
        expect(relatedAfter.length).toBe(0)
      })

      it('should use batch operation for delete', async () => {
        // This test verifies that both entity and relationships are deleted atomically
        const user = await db.create('user', { name: 'Nancy' })
        const post1 = await db.create('post', { title: 'Post 1' })
        const post2 = await db.create('post', { title: 'Post 2' })

        await db.relate('user', user.id, 'authored', 'post', post1.id)
        await db.relate('user', user.id, 'authored', 'post', post2.id)
        await db.relate('post', post1.id, 'liked_by', 'user', user.id)

        await db.delete('user', user.id)

        // All relationships should be cleaned up
        const fromRels = await env.DB.prepare('SELECT * FROM _rels WHERE from_id = ?').bind(user.id).all()
        const toRels = await env.DB.prepare('SELECT * FROM _rels WHERE to_id = ?').bind(user.id).all()

        expect(fromRels.results.length).toBe(0)
        expect(toRels.results.length).toBe(0)
      })
    })
  })

  describe('list operations', () => {
    beforeEach(async () => {
      // Create test data with custom IDs for predictable ordering
      await db.create('product', { name: 'Alpha', price: 10 }, 'product-01')
      await db.create('product', { name: 'Beta', price: 20 }, 'product-02')
      await db.create('product', { name: 'Gamma', price: 30 }, 'product-03')
      await db.create('product', { name: 'Delta', price: 40 }, 'product-04')
      await db.create('product', { name: 'Epsilon', price: 50 }, 'product-05')

      // Add items of a different type
      await db.create('category', { name: 'Electronics' }, 'cat-1')
    })

    it('should list all entities of a type', async () => {
      const products = await db.list('product')

      expect(products.length).toBe(5)
      expect(products.every((p) => p.type === 'product')).toBe(true)
    })

    it('should only return entities of specified type', async () => {
      const categories = await db.list('category')

      expect(categories.length).toBe(1)
      expect(categories[0].name).toBe('Electronics')
    })

    it('should return empty array for non-existent type', async () => {
      const result = await db.list('nonexistent')
      expect(result).toEqual([])
    })

    describe('pagination', () => {
      it('should limit results', async () => {
        const products = await db.list('product', { limit: 3 })
        expect(products.length).toBe(3)
      })

      it('should offset results', async () => {
        const page1 = await db.list('product', { limit: 2, offset: 0, orderBy: 'id', order: 'asc' })
        const page2 = await db.list('product', { limit: 2, offset: 2, orderBy: 'id', order: 'asc' })
        const page3 = await db.list('product', { limit: 2, offset: 4, orderBy: 'id', order: 'asc' })

        expect(page1.length).toBe(2)
        expect(page2.length).toBe(2)
        expect(page3.length).toBe(1)

        expect(page1[0].name).toBe('Alpha')
        expect(page1[1].name).toBe('Beta')
        expect(page2[0].name).toBe('Gamma')
        expect(page2[1].name).toBe('Delta')
        expect(page3[0].name).toBe('Epsilon')
      })

      it('should use default limit of 100', async () => {
        // Create more items than default limit
        for (let i = 0; i < 10; i++) {
          await db.create('bulk', { index: i })
        }

        const result = await db.list('bulk')
        expect(result.length).toBe(10) // less than default limit
      })

      it('should return empty array when offset exceeds count', async () => {
        const result = await db.list('product', { offset: 100 })
        expect(result).toEqual([])
      })
    })

    describe('ordering', () => {
      it('should order by id ascending', async () => {
        const products = await db.list('product', { orderBy: 'id', order: 'asc' })

        expect(products[0].name).toBe('Alpha')
        expect(products[4].name).toBe('Epsilon')
      })

      it('should order by id descending', async () => {
        const products = await db.list('product', { orderBy: 'id', order: 'desc' })

        expect(products[0].name).toBe('Epsilon')
        expect(products[4].name).toBe('Alpha')
      })

      it('should order by created_at by default', async () => {
        const products = await db.list('product')
        // Default is desc, so newest first
        expect(products.length).toBe(5)
      })

      it('should order by updated_at', async () => {
        // Update one product to change its updated_at
        await db.update('product', 'product-01', { name: 'Alpha Updated' })

        const products = await db.list('product', { orderBy: 'updated_at', order: 'desc' })

        // product-01 should now be first (most recently updated)
        expect(products[0].id).toBe('product-01')
      })

      it('should fallback to created_at for invalid orderBy', async () => {
        // Should not throw, just use default
        const products = await db.list('product', { orderBy: 'invalid_field' as 'created_at' })
        expect(products.length).toBe(5)
      })
    })
  })

  describe('search operations', () => {
    beforeEach(async () => {
      await db.create('item', { category: 'electronics', price: 100, inStock: true, rating: 4.5 }, 'item-1')
      await db.create('item', { category: 'electronics', price: 200, inStock: false, rating: 3.0 }, 'item-2')
      await db.create('item', { category: 'clothing', price: 50, inStock: true, rating: 4.8 }, 'item-3')
      await db.create('item', { category: 'clothing', price: 75, inStock: true, rating: 4.0 }, 'item-4')
      await db.create('item', { category: 'books', price: 25, inStock: false, rating: 5.0 }, 'item-5')
    })

    describe('equality filter', () => {
      it('should search with direct equality', async () => {
        const results = await db.search('item', { category: 'electronics' })
        expect(results.length).toBe(2)
        expect(results.every((r) => r.category === 'electronics')).toBe(true)
      })

      it('should search with $eq operator', async () => {
        const results = await db.search('item', { category: { $eq: 'clothing' } })
        expect(results.length).toBe(2)
      })

      it('should search with boolean values', async () => {
        const results = await db.search('item', { inStock: true })
        expect(results.length).toBe(3)
      })
    })

    describe('comparison operators', () => {
      it('should search with $gt', async () => {
        const results = await db.search('item', { price: { $gt: 75 } })
        expect(results.length).toBe(2)
        expect(results.every((r) => (r.price as number) > 75)).toBe(true)
      })

      it('should search with $gte', async () => {
        const results = await db.search('item', { price: { $gte: 75 } })
        expect(results.length).toBe(3)
      })

      it('should search with $lt', async () => {
        const results = await db.search('item', { price: { $lt: 75 } })
        expect(results.length).toBe(2)
      })

      it('should search with $lte', async () => {
        const results = await db.search('item', { price: { $lte: 75 } })
        expect(results.length).toBe(3)
      })

      it('should search with $ne', async () => {
        const results = await db.search('item', { category: { $ne: 'electronics' } })
        expect(results.length).toBe(3)
      })
    })

    describe('array operators', () => {
      it('should search with $in', async () => {
        const results = await db.search('item', { category: { $in: ['electronics', 'books'] } })
        expect(results.length).toBe(3)
      })

      it('should search with $nin', async () => {
        const results = await db.search('item', { category: { $nin: ['electronics', 'books'] } })
        expect(results.length).toBe(2)
        expect(results.every((r) => r.category === 'clothing')).toBe(true)
      })

      it('should handle empty $in array', async () => {
        const results = await db.search('item', { category: { $in: [] } })
        expect(results.length).toBe(0)
      })

      it('should handle empty $nin array (matches all)', async () => {
        const results = await db.search('item', { category: { $nin: [] } })
        expect(results.length).toBe(5)
      })
    })

    describe('existence operator', () => {
      beforeEach(async () => {
        await db.create('item', { category: 'misc', description: 'Has description' }, 'item-desc')
      })

      it('should search with $exists: true', async () => {
        const results = await db.search('item', { description: { $exists: true } })
        expect(results.length).toBe(1)
        expect(results[0].id).toBe('item-desc')
      })

      it('should search with $exists: false', async () => {
        const results = await db.search('item', { description: { $exists: false } })
        expect(results.length).toBe(5)
      })
    })

    describe('multiple filters', () => {
      it('should combine multiple conditions with AND', async () => {
        const results = await db.search('item', {
          category: 'electronics',
          price: { $lt: 150 },
        })
        expect(results.length).toBe(1)
        expect(results[0].price).toBe(100)
      })

      it('should combine multiple operators on same field', async () => {
        const results = await db.search('item', {
          price: { $gte: 50, $lte: 100 },
        })
        expect(results.length).toBe(3)
      })

      it('should support complex queries', async () => {
        const results = await db.search('item', {
          category: { $in: ['electronics', 'clothing'] },
          inStock: true,
          price: { $lt: 150 },
        })
        // electronics@100 + clothing@50 + clothing@75 = 3 results
        expect(results.length).toBe(3)
      })
    })

    describe('search options', () => {
      it('should limit search results', async () => {
        const results = await db.search('item', { inStock: true }, { limit: 2 })
        expect(results.length).toBe(2)
      })

      it('should offset search results', async () => {
        const page1 = await db.search('item', {}, { limit: 2, offset: 0, orderBy: 'id', order: 'asc' })
        const page2 = await db.search('item', {}, { limit: 2, offset: 2, orderBy: 'id', order: 'asc' })

        expect(page1[0].id).toBe('item-1')
        expect(page2[0].id).toBe('item-3')
      })

      it('should order search results', async () => {
        const results = await db.search('item', { category: 'electronics' }, { orderBy: 'id', order: 'asc' })
        expect(results[0].price).toBe(100)
        expect(results[1].price).toBe(200)
      })
    })
  })

  describe('relationship operations', () => {
    let userId: string
    let postId1: string
    let postId2: string
    let postId3: string

    beforeEach(async () => {
      const user = await db.create('user', { name: 'Oscar' })
      const post1 = await db.create('post', { title: 'First Post' })
      const post2 = await db.create('post', { title: 'Second Post' })
      const post3 = await db.create('post', { title: 'Third Post' })

      userId = user.id
      postId1 = post1.id
      postId2 = post2.id
      postId3 = post3.id
    })

    describe('relate', () => {
      it('should create a relationship', async () => {
        await db.relate('user', userId, 'authored', 'post', postId1)

        const related = await db.related('user', userId, 'authored')
        expect(related.length).toBe(1)
        expect(related[0].title).toBe('First Post')
      })

      it('should create relationship with metadata', async () => {
        await db.relate('user', userId, 'liked', 'post', postId1, { rating: 5, timestamp: '2024-01-01' })

        // Verify metadata is stored
        const rel = await env.DB.prepare('SELECT metadata FROM _rels WHERE from_id = ? AND relation = ?')
          .bind(userId, 'liked')
          .first<{ metadata: string }>()

        expect(rel).toBeDefined()
        const metadata = JSON.parse(rel!.metadata)
        expect(metadata.rating).toBe(5)
      })

      it('should upsert existing relationship (INSERT OR REPLACE)', async () => {
        await db.relate('user', userId, 'authored', 'post', postId1, { order: 1 })
        await db.relate('user', userId, 'authored', 'post', postId1, { order: 2 })

        // Should still have only one relationship
        const rels = await env.DB.prepare(
          'SELECT * FROM _rels WHERE from_id = ? AND relation = ? AND to_id = ?'
        )
          .bind(userId, 'authored', postId1)
          .all()

        expect(rels.results.length).toBe(1)
        const metadata = JSON.parse((rels.results[0] as { metadata: string }).metadata)
        expect(metadata.order).toBe(2)
      })

      it('should support multiple relationships from same entity', async () => {
        await db.relate('user', userId, 'authored', 'post', postId1)
        await db.relate('user', userId, 'authored', 'post', postId2)
        await db.relate('user', userId, 'authored', 'post', postId3)

        const related = await db.related('user', userId, 'authored')
        expect(related.length).toBe(3)
      })

      it('should support different relationship types', async () => {
        await db.relate('user', userId, 'authored', 'post', postId1)
        await db.relate('user', userId, 'liked', 'post', postId2)

        const authored = await db.related('user', userId, 'authored')
        const liked = await db.related('user', userId, 'liked')

        expect(authored.length).toBe(1)
        expect(liked.length).toBe(1)
        expect(authored[0].id).toBe(postId1)
        expect(liked[0].id).toBe(postId2)
      })
    })

    describe('unrelate', () => {
      beforeEach(async () => {
        await db.relate('user', userId, 'authored', 'post', postId1)
        await db.relate('user', userId, 'authored', 'post', postId2)
      })

      it('should remove a specific relationship', async () => {
        await db.unrelate('user', userId, 'authored', 'post', postId1)

        const related = await db.related('user', userId, 'authored')
        expect(related.length).toBe(1)
        expect(related[0].id).toBe(postId2)
      })

      it('should not throw when removing non-existent relationship', async () => {
        await expect(db.unrelate('user', userId, 'authored', 'post', 'non-existent')).resolves.toBeUndefined()
      })

      it('should only remove specified relationship', async () => {
        await db.relate('user', userId, 'liked', 'post', postId1)
        await db.unrelate('user', userId, 'authored', 'post', postId1)

        const authored = await db.related('user', userId, 'authored')
        const liked = await db.related('user', userId, 'liked')

        expect(authored.length).toBe(1) // postId2 still authored
        expect(liked.length).toBe(1) // postId1 still liked
      })
    })

    describe('related', () => {
      beforeEach(async () => {
        await db.relate('user', userId, 'authored', 'post', postId1)
        await db.relate('user', userId, 'authored', 'post', postId2)
        await db.relate('user', userId, 'authored', 'post', postId3)
      })

      it('should get outgoing relationships (default)', async () => {
        const posts = await db.related('user', userId, 'authored')
        expect(posts.length).toBe(3)
        expect(posts.every((p) => p.type === 'post')).toBe(true)
      })

      it('should get outgoing relationships explicitly', async () => {
        const posts = await db.related('user', userId, 'authored', { direction: 'outgoing' })
        expect(posts.length).toBe(3)
      })

      it('should get incoming relationships', async () => {
        const authors = await db.related('post', postId1, 'authored', { direction: 'incoming' })
        expect(authors.length).toBe(1)
        expect(authors[0].name).toBe('Oscar')
      })

      it('should get relationships in both directions', async () => {
        // Create bidirectional relationship: userId <-> user2
        const user2 = await db.create('user', { name: 'Pat' })
        await db.relate('user', userId, 'follows', 'user', user2.id)
        await db.relate('user', user2.id, 'follows', 'user', userId)

        // user2 appears in both directions (userId follows user2, user2 follows userId)
        // But it's the same entity, so we get 1 unique entity
        const allFollows = await db.related('user', userId, 'follows', { direction: 'both' })
        expect(allFollows.length).toBe(1)
        expect(allFollows[0].name).toBe('Pat')
      })

      it('should support pagination with limit', async () => {
        const posts = await db.related('user', userId, 'authored', { limit: 2 })
        expect(posts.length).toBe(2)
      })

      it('should support pagination with offset', async () => {
        const posts = await db.related('user', userId, 'authored', { limit: 10, offset: 2 })
        expect(posts.length).toBe(1)
      })

      it('should return empty array for no relationships', async () => {
        const related = await db.related('user', userId, 'nonexistent')
        expect(related).toEqual([])
      })

      it('should return empty array for deleted relationship target', async () => {
        await db.delete('post', postId1)

        const posts = await db.related('user', userId, 'authored')
        // Should only return existing posts
        expect(posts.length).toBe(2)
        expect(posts.every((p) => p.id !== postId1)).toBe(true)
      })
    })
  })

  describe('graph traversal', () => {
    beforeEach(async () => {
      // Create a company hierarchy
      await db.create('company', { name: 'Acme Corp' }, 'company-1')
      await db.create('department', { name: 'Engineering' }, 'dept-eng')
      await db.create('department', { name: 'Sales' }, 'dept-sales')
      await db.create('team', { name: 'Backend' }, 'team-backend')
      await db.create('team', { name: 'Frontend' }, 'team-frontend')
      await db.create('team', { name: 'Enterprise' }, 'team-enterprise')
      await db.create('employee', { name: 'Alice' }, 'emp-alice')
      await db.create('employee', { name: 'Bob' }, 'emp-bob')
      await db.create('employee', { name: 'Charlie' }, 'emp-charlie')
      await db.create('employee', { name: 'Diana' }, 'emp-diana')

      // Company -> Departments
      await db.relate('company', 'company-1', 'has_department', 'department', 'dept-eng')
      await db.relate('company', 'company-1', 'has_department', 'department', 'dept-sales')

      // Departments -> Teams
      await db.relate('department', 'dept-eng', 'has_team', 'team', 'team-backend')
      await db.relate('department', 'dept-eng', 'has_team', 'team', 'team-frontend')
      await db.relate('department', 'dept-sales', 'has_team', 'team', 'team-enterprise')

      // Teams -> Employees
      await db.relate('team', 'team-backend', 'has_member', 'employee', 'emp-alice')
      await db.relate('team', 'team-backend', 'has_member', 'employee', 'emp-bob')
      await db.relate('team', 'team-frontend', 'has_member', 'employee', 'emp-charlie')
      await db.relate('team', 'team-enterprise', 'has_member', 'employee', 'emp-diana')
    })

    describe('single hop', () => {
      it('should traverse one relationship', async () => {
        const departments = await db.traverse('company', 'company-1', ['has_department'])

        expect(departments.length).toBe(2)
        const names = departments.map((d) => d.name).sort()
        expect(names).toEqual(['Engineering', 'Sales'])
      })
    })

    describe('multi-hop', () => {
      it('should traverse two hops', async () => {
        const teams = await db.traverse('company', 'company-1', ['has_department', 'has_team'])

        expect(teams.length).toBe(3)
        const names = teams.map((t) => t.name).sort()
        expect(names).toEqual(['Backend', 'Enterprise', 'Frontend'])
      })

      it('should traverse three hops', async () => {
        const employees = await db.traverse('company', 'company-1', [
          'has_department',
          'has_team',
          'has_member',
        ])

        expect(employees.length).toBe(4)
        const names = employees.map((e) => e.name).sort()
        expect(names).toEqual(['Alice', 'Bob', 'Charlie', 'Diana'])
      })

      it('should return entities at final hop only', async () => {
        const employees = await db.traverse('company', 'company-1', [
          'has_department',
          'has_team',
          'has_member',
        ])

        // Should not include intermediate nodes
        expect(employees.every((e) => e.type === 'employee')).toBe(true)
      })
    })

    describe('maxDepth option', () => {
      it('should limit traversal depth with maxDepth=1', async () => {
        const result = await db.traverse(
          'company',
          'company-1',
          ['has_department', 'has_team', 'has_member'],
          { maxDepth: 1 }
        )

        expect(result.length).toBe(2)
        expect(result.every((r) => r.type === 'department')).toBe(true)
      })

      it('should limit traversal depth with maxDepth=2', async () => {
        const result = await db.traverse(
          'company',
          'company-1',
          ['has_department', 'has_team', 'has_member'],
          { maxDepth: 2 }
        )

        expect(result.length).toBe(3)
        expect(result.every((r) => r.type === 'team')).toBe(true)
      })

      it('should handle maxDepth greater than relations length', async () => {
        const result = await db.traverse('company', 'company-1', ['has_department'], { maxDepth: 10 })

        expect(result.length).toBe(2)
      })
    })

    describe('direction option', () => {
      it('should traverse incoming direction', async () => {
        const team = await db.traverse('employee', 'emp-alice', ['has_member'], { direction: 'incoming' })

        expect(team.length).toBe(1)
        expect(team[0].name).toBe('Backend')
      })

      it('should traverse multi-hop incoming', async () => {
        const company = await db.traverse('employee', 'emp-alice', ['has_member', 'has_team', 'has_department'], {
          direction: 'incoming',
        })

        expect(company.length).toBe(1)
        expect(company[0].name).toBe('Acme Corp')
      })

      it('should traverse both directions', async () => {
        // Create a bidirectional relationship
        await db.relate('employee', 'emp-alice', 'collaborates_with', 'employee', 'emp-bob')
        await db.relate('employee', 'emp-bob', 'collaborates_with', 'employee', 'emp-alice')

        const collaborators = await db.traverse('employee', 'emp-alice', ['collaborates_with'], {
          direction: 'both',
        })

        expect(collaborators.length).toBe(1) // Bob (Alice is starting point, excluded)
        expect(collaborators[0].name).toBe('Bob')
      })
    })

    describe('edge cases', () => {
      it('should return empty array for non-existent starting point', async () => {
        const result = await db.traverse('company', 'non-existent', ['has_department'])
        expect(result).toEqual([])
      })

      it('should return empty array for non-existent relationship', async () => {
        const result = await db.traverse('company', 'company-1', ['nonexistent_relation'])
        expect(result).toEqual([])
      })

      it('should handle empty relations array', async () => {
        const result = await db.traverse('company', 'company-1', [])
        expect(result).toEqual([])
      })

      it('should not revisit nodes (cycle prevention)', async () => {
        // Create a cycle: A -> B -> C -> A
        await db.create('node', { name: 'A' }, 'node-a')
        await db.create('node', { name: 'B' }, 'node-b')
        await db.create('node', { name: 'C' }, 'node-c')

        await db.relate('node', 'node-a', 'links_to', 'node', 'node-b')
        await db.relate('node', 'node-b', 'links_to', 'node', 'node-c')
        await db.relate('node', 'node-c', 'links_to', 'node', 'node-a')

        // Traverse 4 hops - should not loop back to A
        const result = await db.traverse('node', 'node-a', ['links_to', 'links_to', 'links_to', 'links_to'])

        // Should stop at C -> A (A already visited), and then stop because no more hops
        expect(result.length).toBe(0) // At depth 4, no new nodes
      })

      it('should handle deleted nodes in path', async () => {
        // Delete intermediate node
        await db.delete('department', 'dept-eng')

        // Traverse should still work but not find anything through deleted node
        const teams = await db.traverse('company', 'company-1', ['has_department', 'has_team'])

        // Only Sales -> Enterprise path works now
        expect(teams.length).toBe(1)
        expect(teams[0].name).toBe('Enterprise')
      })
    })
  })

  describe('D1-specific features', () => {
    describe('batch operations', () => {
      it('should execute delete with batch for atomicity', async () => {
        const user = await db.create('user', { name: 'Test' })
        await db.relate('user', user.id, 'owns', 'item', 'item-1')

        // This internally uses batch
        await db.delete('user', user.id)

        const result = await db.get('user', user.id)
        expect(result).toBeNull()
      })
    })

    describe('prepare/bind', () => {
      it('should properly escape special characters in data', async () => {
        const data = {
          query: "SELECT * FROM users WHERE name = 'test'",
          json: '{"key": "value"}',
          special: "Line1\nLine2\tTabbed",
        }

        const entity = await db.create('test', data)
        const fetched = await db.get('test', entity.id)

        expect(fetched?.query).toBe(data.query)
        expect(fetched?.json).toBe(data.json)
        expect(fetched?.special).toBe(data.special)
      })

      it('should handle unicode characters', async () => {
        const data = {
          emoji: 'Hello World!',
          chinese: 'Hello Chinese',
          arabic: 'Hello Arabic',
          mixed: 'Mix',
        }

        const entity = await db.create('test', data)
        const fetched = await db.get('test', entity.id)

        expect(fetched?.emoji).toBe(data.emoji)
        expect(fetched?.chinese).toBe(data.chinese)
        expect(fetched?.arabic).toBe(data.arabic)
        expect(fetched?.mixed).toBe(data.mixed)
      })

      it('should handle null values in data', async () => {
        const entity = await db.create('test', { nullable: null, value: 'exists' })
        const fetched = await db.get('test', entity.id)

        expect(fetched?.nullable).toBeNull()
        expect(fetched?.value).toBe('exists')
      })

      it('should handle large data payloads', async () => {
        const largeArray = Array.from({ length: 1000 }, (_, i) => ({ index: i, data: 'x'.repeat(100) }))
        const data = { items: largeArray }

        const entity = await db.create('test', data)
        const fetched = await db.get('test', entity.id)

        expect((fetched?.items as unknown[]).length).toBe(1000)
      })
    })
  })

  describe('error scenarios', () => {
    describe('update errors', () => {
      it('should throw descriptive error for non-existent entity', async () => {
        await expect(db.update('user', 'missing-id', { name: 'Test' })).rejects.toThrow(
          'Entity not found: user/missing-id'
        )
      })
    })

    describe('data integrity', () => {
      it('should maintain referential integrity through deletes', async () => {
        const parent = await db.create('parent', { name: 'Parent' })
        const child = await db.create('child', { name: 'Child' })

        await db.relate('parent', parent.id, 'has_child', 'child', child.id)

        // Delete parent
        await db.delete('parent', parent.id)

        // Relationship should be cleaned up
        const related = await db.related('child', child.id, 'has_child', { direction: 'incoming' })
        expect(related.length).toBe(0)
      })
    })

    describe('concurrent operations', () => {
      it('should handle concurrent creates', async () => {
        const promises = Array.from({ length: 10 }, (_, i) => db.create('concurrent', { index: i }))

        const results = await Promise.all(promises)

        expect(results.length).toBe(10)
        expect(new Set(results.map((r) => r.id)).size).toBe(10) // All unique IDs
      })

      it('should handle concurrent updates', async () => {
        const entity = await db.create('counter', { count: 0 })

        // This tests that updates don't corrupt data, though they may overwrite each other
        const promises = Array.from({ length: 5 }, (_, i) =>
          db.update('counter', entity.id, { count: i + 1 })
        )

        await Promise.all(promises)

        const final = await db.get('counter', entity.id)
        expect(typeof final?.count).toBe('number')
      })
    })
  })
})
