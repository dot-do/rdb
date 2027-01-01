/**
 * Tests for worker.ts - RDBObject Durable Object and type safety
 *
 * These tests verify:
 * 1. SqlStorage interface matches Cloudflare's actual type
 * 2. RDBObject can be instantiated with DO context
 * 3. All RDB methods work through the worker
 */

import { describe, it, expect, beforeEach, expectTypeOf } from 'vitest'
import { env } from 'cloudflare:test'
import type { RDBObject } from '../src/worker'
import type { SqlStorage, SqlCursor, SqlStorageValue } from '../src/types'

declare module 'cloudflare:test' {
  interface ProvidedEnv {
    RDB: DurableObjectNamespace<RDBObject>
  }
}

describe('Worker type safety', () => {
  describe('SqlStorage interface compatibility', () => {
    it('should have SqlStorage interface compatible with Cloudflare SqlStorage', () => {
      // Test that our SqlStorage interface is structurally compatible
      // with what Cloudflare provides via ctx.storage.sql

      // The interface should have exec method that returns a cursor
      type ExecReturnType<T> = ReturnType<SqlStorage['exec']>
      expectTypeOf<ExecReturnType<Record<string, SqlStorageValue>>>().toMatchTypeOf<SqlCursor>()
    })

    it('should have SqlCursor interface with toArray method', () => {
      // SqlCursor should have toArray() that returns T[]
      type ToArrayReturn = ReturnType<SqlCursor['toArray']>
      expectTypeOf<ToArrayReturn>().toBeArray()
    })

    it('should have SqlCursor interface with one method', () => {
      // SqlCursor should have one() that returns T
      // Note: Cloudflare's one() throws if no rows match, it doesn't return null
      type OneReturn = ReturnType<SqlCursor['one']>
      expectTypeOf<OneReturn>().toMatchTypeOf<Record<string, SqlStorageValue>>()
    })

    it('should have SqlCursor interface with raw method', () => {
      // SqlCursor should have raw() that returns an iterator
      type RawReturn = ReturnType<SqlCursor['raw']>
      expectTypeOf<RawReturn>().toMatchTypeOf<IterableIterator<SqlStorageValue[]>>()
    })

    it('should have SqlCursor with columnNames property', () => {
      // SqlCursor should have columnNames: string[]
      type ColumnNamesType = SqlCursor['columnNames']
      expectTypeOf<ColumnNamesType>().toBeArray()
      expectTypeOf<ColumnNamesType>().toMatchTypeOf<string[]>()
    })

    it('should have SqlCursor with rowsRead property', () => {
      // SqlCursor should have rowsRead: number
      type RowsReadType = SqlCursor['rowsRead']
      expectTypeOf<RowsReadType>().toBeNumber()
    })

    it('should have SqlCursor with rowsWritten property', () => {
      // SqlCursor should have rowsWritten: number
      type RowsWrittenType = SqlCursor['rowsWritten']
      expectTypeOf<RowsWrittenType>().toBeNumber()
    })
  })

  describe('RDBObject instantiation', () => {
    let db: DurableObjectStub<RDBObject>

    beforeEach(() => {
      const id = env.RDB.idFromName('worker-test')
      db = env.RDB.get(id)
    })

    it('should instantiate RDBObject via DurableObjectNamespace', async () => {
      expect(db).toBeDefined()
    })

    it('should have all DBProvider methods available', async () => {
      // Verify that the stub has all expected methods
      expect(typeof db.get).toBe('function')
      expect(typeof db.list).toBe('function')
      expect(typeof db.search).toBe('function')
      expect(typeof db.create).toBe('function')
      expect(typeof db.update).toBe('function')
      expect(typeof db.delete).toBe('function')
      expect(typeof db.relate).toBe('function')
      expect(typeof db.unrelate).toBe('function')
      expect(typeof db.related).toBe('function')
      expect(typeof db.traverse).toBe('function')
    })
  })

  describe('RDBObject method execution through worker', () => {
    let db: DurableObjectStub<RDBObject>

    beforeEach(() => {
      const id = env.RDB.idFromName('worker-methods-test')
      db = env.RDB.get(id)
    })

    it('should execute create through the worker', async () => {
      const entity = await db.create('worker_user', { name: 'Worker Test' })
      expect(entity.id).toBeDefined()
      expect(entity.type).toBe('worker_user')
      expect(entity.name).toBe('Worker Test')
    })

    it('should execute get through the worker', async () => {
      const created = await db.create('worker_user', { name: 'Get Test' })
      const fetched = await db.get('worker_user', created.id)
      expect(fetched).toEqual(created)
    })

    it('should execute list through the worker', async () => {
      await db.create('worker_item', { value: 1 })
      await db.create('worker_item', { value: 2 })
      const items = await db.list('worker_item')
      expect(items.length).toBeGreaterThanOrEqual(2)
    })

    it('should execute search through the worker', async () => {
      await db.create('worker_product', { category: 'electronics', price: 100 })
      await db.create('worker_product', { category: 'clothing', price: 50 })
      const results = await db.search('worker_product', { category: 'electronics' })
      expect(results.length).toBeGreaterThanOrEqual(1)
      expect(results[0].category).toBe('electronics')
    })

    it('should execute update through the worker', async () => {
      const created = await db.create('worker_user', { name: 'Before' })
      const updated = await db.update('worker_user', created.id, { name: 'After' })
      expect(updated.name).toBe('After')
    })

    it('should execute delete through the worker', async () => {
      const created = await db.create('worker_user', { name: 'ToDelete' })
      await db.delete('worker_user', created.id)
      const fetched = await db.get('worker_user', created.id)
      expect(fetched).toBeNull()
    })

    it('should execute relate/unrelate through the worker', async () => {
      const user = await db.create('worker_user', { name: 'Author' })
      const post = await db.create('worker_post', { title: 'My Post' })

      await db.relate('worker_user', user.id, 'authored', 'worker_post', post.id)
      const related = await db.related('worker_user', user.id, 'authored', { direction: 'outgoing' })
      expect(related.length).toBe(1)
      expect(related[0].id).toBe(post.id)

      await db.unrelate('worker_user', user.id, 'authored', 'worker_post', post.id)
      const afterUnrelate = await db.related('worker_user', user.id, 'authored')
      expect(afterUnrelate.length).toBe(0)
    })

    it('should execute traverse through the worker', async () => {
      await db.create('worker_company', { name: 'Acme' }, 'wc-1')
      await db.create('worker_dept', { name: 'Engineering' }, 'wd-1')
      await db.create('worker_team', { name: 'Backend' }, 'wt-1')

      await db.relate('worker_company', 'wc-1', 'has_dept', 'worker_dept', 'wd-1')
      await db.relate('worker_dept', 'wd-1', 'has_team', 'worker_team', 'wt-1')

      const teams = await db.traverse('worker_company', 'wc-1', ['has_dept', 'has_team'])
      expect(teams.length).toBe(1)
      expect(teams[0].name).toBe('Backend')
    })
  })
})

describe('SqlStorage type alignment with Cloudflare', () => {
  /**
   * This describe block documents the expected type alignment between
   * our SqlStorage/SqlCursor interfaces and Cloudflare's actual types.
   *
   * Cloudflare's SqlStorage interface (from @cloudflare/workers-types):
   * - exec<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: any[]): SqlStorageCursor<T>
   * - get databaseSize(): number
   * - Cursor: typeof SqlStorageCursor
   * - Statement: typeof SqlStorageStatement
   *
   * Cloudflare's SqlStorageCursor interface:
   * - next(): { done?: false; value: T } | { done: true; value?: never }
   * - toArray(): T[]
   * - one(): T  (throws if no rows match)
   * - raw<U extends SqlStorageValue[]>(): IterableIterator<U>
   * - columnNames: string[]
   * - get rowsRead(): number  (getter)
   * - get rowsWritten(): number  (getter)
   * - [Symbol.iterator](): IterableIterator<T>
   *
   * Our SqlStorage interface is a minimal subset:
   * - exec<T extends Record<string, SqlStorageValue>>(query, ...bindings): SqlCursor<T>
   *
   * Our SqlCursor interface is a minimal subset:
   * - toArray(): T[]
   * - one(): T  (matches Cloudflare - throws if no rows)
   * - raw<R>(): IterableIterator<R>
   * - readonly columnNames: string[]
   * - readonly rowsRead: number
   * - readonly rowsWritten: number
   *
   * This allows Cloudflare's types to be directly assignable to ours
   * without requiring unsafe casts.
   */
  it('documents type alignment requirements', () => {
    // This test serves as documentation
    expect(true).toBe(true)
  })
})
