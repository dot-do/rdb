/**
 * Tests for RDB client (RPC client wrapper)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRDBClient, RDBClient } from '../src/client'
import type { Entity, DBProviderExtended } from '../src/types'

// Mock the RPC module
vi.mock('rpc.do', () => {
  return {
    RPC: vi.fn(),
  }
})

import { RPC } from 'rpc.do'

const mockedRPC = vi.mocked(RPC)

describe('RDB Client', () => {
  // Mock database stub that simulates the RPC responses
  let mockDbStub: Record<string, ReturnType<typeof vi.fn>>

  beforeEach(() => {
    vi.clearAllMocks()

    // Create fresh mock stub for each test
    mockDbStub = {
      get: vi.fn(),
      list: vi.fn(),
      search: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      relate: vi.fn(),
      unrelate: vi.fn(),
      related: vi.fn(),
      traverse: vi.fn(),
    }

    // Mock the RPC function to return a mock client
    mockedRPC.mockReturnValue({
      db: vi.fn().mockReturnValue(mockDbStub),
    } as unknown as ReturnType<typeof RPC>)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('createRDBClient factory', () => {
    it('should create a client with URL', () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })

      expect(client).toBeDefined()
      expect(typeof client.get).toBe('function')
      expect(typeof client.list).toBe('function')
      expect(typeof client.search).toBe('function')
      expect(typeof client.create).toBe('function')
      expect(typeof client.update).toBe('function')
      expect(typeof client.delete).toBe('function')
      expect(typeof client.relate).toBe('function')
      expect(typeof client.unrelate).toBe('function')
      expect(typeof client.related).toBe('function')
      expect(typeof client.traverse).toBe('function')
    })

    it('should create RPC client with correct URL', () => {
      createRDBClient({ url: 'https://rdb.example.workers.dev' })

      expect(mockedRPC).toHaveBeenCalledWith('https://rdb.example.workers.dev')
    })

    it('should use "default" database when not specified', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
      mockDbStub.get.mockResolvedValue(null)

      await client.get('user', '123')

      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).toHaveBeenCalledWith('default')
    })

    it('should use specified database name', async () => {
      const client = createRDBClient({
        url: 'https://rdb.example.workers.dev',
        database: 'my-database',
      })
      mockDbStub.get.mockResolvedValue(null)

      await client.get('user', '123')

      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).toHaveBeenCalledWith('my-database')
    })

    it('should lazily initialize database connection', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })

      // db() should not be called immediately
      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).not.toHaveBeenCalled()

      // Call a method
      mockDbStub.get.mockResolvedValue(null)
      await client.get('user', '123')

      // Now db() should have been called
      expect(rpcResult.db).toHaveBeenCalledTimes(1)

      // Second call should reuse the same connection
      await client.get('user', '456')
      expect(rpcResult.db).toHaveBeenCalledTimes(1)
    })
  })

  describe('RDBClient class', () => {
    it('should create an instance with config', () => {
      const client = new RDBClient({ url: 'https://rdb.example.workers.dev' })

      expect(client).toBeInstanceOf(RDBClient)
      expect(client).toHaveProperty('get')
      expect(client).toHaveProperty('list')
      expect(client).toHaveProperty('search')
      expect(client).toHaveProperty('create')
      expect(client).toHaveProperty('update')
      expect(client).toHaveProperty('delete')
      expect(client).toHaveProperty('relate')
      expect(client).toHaveProperty('unrelate')
      expect(client).toHaveProperty('related')
      expect(client).toHaveProperty('traverse')
    })

    it('should implement DBProviderExtended interface', () => {
      const client = new RDBClient({ url: 'https://rdb.example.workers.dev' })

      // Type check - should compile if client implements DBProviderExtended
      const provider: DBProviderExtended = client
      expect(provider).toBe(client)
    })
  })

  describe('CRUD operations', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    describe('get()', () => {
      it('should fetch an entity by type and id', async () => {
        const mockEntity: Entity = {
          id: 'user-123',
          type: 'user',
          name: 'Alice',
          email: 'alice@example.com',
        }
        mockDbStub.get.mockResolvedValue(mockEntity)

        const result = await client.get('user', 'user-123')

        expect(mockDbStub.get).toHaveBeenCalledWith('user', 'user-123')
        expect(result).toEqual(mockEntity)
      })

      it('should return null for non-existent entity', async () => {
        mockDbStub.get.mockResolvedValue(null)

        const result = await client.get('user', 'non-existent')

        expect(mockDbStub.get).toHaveBeenCalledWith('user', 'non-existent')
        expect(result).toBeNull()
      })
    })

    describe('list()', () => {
      it('should list entities by type', async () => {
        const mockEntities: Entity[] = [
          { id: '1', type: 'user', name: 'Alice' },
          { id: '2', type: 'user', name: 'Bob' },
        ]
        mockDbStub.list.mockResolvedValue(mockEntities)

        const result = await client.list('user')

        expect(mockDbStub.list).toHaveBeenCalledWith('user', undefined)
        expect(result).toEqual(mockEntities)
      })

      it('should pass list options', async () => {
        mockDbStub.list.mockResolvedValue([])

        await client.list('user', { limit: 10, offset: 5, orderBy: 'id', order: 'asc' })

        expect(mockDbStub.list).toHaveBeenCalledWith('user', {
          limit: 10,
          offset: 5,
          orderBy: 'id',
          order: 'asc',
        })
      })
    })

    describe('search()', () => {
      it('should search with filter', async () => {
        const mockEntities: Entity[] = [{ id: '1', type: 'user', role: 'admin' }]
        mockDbStub.search.mockResolvedValue(mockEntities)

        const result = await client.search('user', { role: 'admin' })

        expect(mockDbStub.search).toHaveBeenCalledWith('user', { role: 'admin' }, undefined)
        expect(result).toEqual(mockEntities)
      })

      it('should pass search options', async () => {
        mockDbStub.search.mockResolvedValue([])

        await client.search('user', { active: true }, { limit: 5 })

        expect(mockDbStub.search).toHaveBeenCalledWith('user', { active: true }, { limit: 5 })
      })

      it('should support complex filters', async () => {
        mockDbStub.search.mockResolvedValue([])

        await client.search('product', {
          price: { $gt: 100 },
          category: { $in: ['electronics', 'gadgets'] },
        })

        expect(mockDbStub.search).toHaveBeenCalledWith(
          'product',
          {
            price: { $gt: 100 },
            category: { $in: ['electronics', 'gadgets'] },
          },
          undefined
        )
      })
    })

    describe('create()', () => {
      it('should create an entity', async () => {
        const mockEntity: Entity = {
          id: 'new-123',
          type: 'user',
          name: 'New User',
          _created_at: '2024-01-01T00:00:00.000Z',
          _updated_at: '2024-01-01T00:00:00.000Z',
        }
        mockDbStub.create.mockResolvedValue(mockEntity)

        const result = await client.create('user', { name: 'New User' })

        expect(mockDbStub.create).toHaveBeenCalledWith('user', { name: 'New User' }, undefined)
        expect(result).toEqual(mockEntity)
      })

      it('should create an entity with custom ID', async () => {
        const mockEntity: Entity = { id: 'custom-id', type: 'user', name: 'User' }
        mockDbStub.create.mockResolvedValue(mockEntity)

        const result = await client.create('user', { name: 'User' }, 'custom-id')

        expect(mockDbStub.create).toHaveBeenCalledWith('user', { name: 'User' }, 'custom-id')
        expect(result.id).toBe('custom-id')
      })
    })

    describe('update()', () => {
      it('should update an entity', async () => {
        const mockEntity: Entity = {
          id: 'user-123',
          type: 'user',
          name: 'Updated Name',
          _updated_at: '2024-01-02T00:00:00.000Z',
        }
        mockDbStub.update.mockResolvedValue(mockEntity)

        const result = await client.update('user', 'user-123', { name: 'Updated Name' })

        expect(mockDbStub.update).toHaveBeenCalledWith('user', 'user-123', { name: 'Updated Name' })
        expect(result).toEqual(mockEntity)
      })
    })

    describe('delete()', () => {
      it('should delete an entity', async () => {
        mockDbStub.delete.mockResolvedValue(undefined)

        await client.delete('user', 'user-123')

        expect(mockDbStub.delete).toHaveBeenCalledWith('user', 'user-123')
      })
    })
  })

  describe('Relationship operations', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    describe('relate()', () => {
      it('should create a relationship', async () => {
        mockDbStub.relate.mockResolvedValue(undefined)

        await client.relate('user', 'user-1', 'follows', 'user', 'user-2')

        expect(mockDbStub.relate).toHaveBeenCalledWith(
          'user',
          'user-1',
          'follows',
          'user',
          'user-2',
          undefined
        )
      })

      it('should create a relationship with metadata', async () => {
        mockDbStub.relate.mockResolvedValue(undefined)

        await client.relate('user', 'user-1', 'likes', 'post', 'post-1', { timestamp: 1234567890 })

        expect(mockDbStub.relate).toHaveBeenCalledWith('user', 'user-1', 'likes', 'post', 'post-1', {
          timestamp: 1234567890,
        })
      })
    })

    describe('unrelate()', () => {
      it('should remove a relationship', async () => {
        mockDbStub.unrelate.mockResolvedValue(undefined)

        await client.unrelate('user', 'user-1', 'follows', 'user', 'user-2')

        expect(mockDbStub.unrelate).toHaveBeenCalledWith('user', 'user-1', 'follows', 'user', 'user-2')
      })
    })

    describe('related()', () => {
      it('should fetch related entities', async () => {
        const mockRelated: Entity[] = [
          { id: 'user-2', type: 'user', name: 'Bob' },
          { id: 'user-3', type: 'user', name: 'Charlie' },
        ]
        mockDbStub.related.mockResolvedValue(mockRelated)

        const result = await client.related('user', 'user-1', 'follows')

        expect(mockDbStub.related).toHaveBeenCalledWith('user', 'user-1', 'follows', undefined)
        expect(result).toEqual(mockRelated)
      })

      it('should pass related options', async () => {
        mockDbStub.related.mockResolvedValue([])

        await client.related('user', 'user-1', 'follows', {
          direction: 'outgoing',
          limit: 10,
        })

        expect(mockDbStub.related).toHaveBeenCalledWith('user', 'user-1', 'follows', {
          direction: 'outgoing',
          limit: 10,
        })
      })

      it('should support incoming direction', async () => {
        mockDbStub.related.mockResolvedValue([])

        await client.related('post', 'post-1', 'authored', {
          direction: 'incoming',
        })

        expect(mockDbStub.related).toHaveBeenCalledWith('post', 'post-1', 'authored', {
          direction: 'incoming',
        })
      })
    })
  })

  describe('traverse()', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should traverse single hop', async () => {
      const mockResults: Entity[] = [{ id: 'dept-1', type: 'department', name: 'Engineering' }]
      mockDbStub.traverse.mockResolvedValue(mockResults)

      const result = await client.traverse('company', 'company-1', ['has_department'])

      expect(mockDbStub.traverse).toHaveBeenCalledWith(
        'company',
        'company-1',
        ['has_department'],
        undefined
      )
      expect(result).toEqual(mockResults)
    })

    it('should traverse multiple hops', async () => {
      const mockResults: Entity[] = [{ id: 'emp-1', type: 'employee', name: 'Alice' }]
      mockDbStub.traverse.mockResolvedValue(mockResults)

      const result = await client.traverse('company', 'company-1', [
        'has_department',
        'has_team',
        'has_member',
      ])

      expect(mockDbStub.traverse).toHaveBeenCalledWith(
        'company',
        'company-1',
        ['has_department', 'has_team', 'has_member'],
        undefined
      )
      expect(result).toEqual(mockResults)
    })

    it('should pass traverse options', async () => {
      mockDbStub.traverse.mockResolvedValue([])

      await client.traverse('company', 'company-1', ['has_department'], {
        maxDepth: 2,
        direction: 'outgoing',
        includeMetadata: true,
      })

      expect(mockDbStub.traverse).toHaveBeenCalledWith('company', 'company-1', ['has_department'], {
        maxDepth: 2,
        direction: 'outgoing',
        includeMetadata: true,
      })
    })
  })

  describe('Error handling', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should propagate errors from get()', async () => {
      const error = new Error('Entity not found')
      mockDbStub.get.mockRejectedValue(error)

      await expect(client.get('user', 'non-existent')).rejects.toThrow('Entity not found')
    })

    it('should propagate errors from create()', async () => {
      const error = new Error('Validation failed')
      mockDbStub.create.mockRejectedValue(error)

      await expect(client.create('user', { name: '' })).rejects.toThrow('Validation failed')
    })

    it('should propagate errors from update()', async () => {
      const error = new Error('Entity not found')
      mockDbStub.update.mockRejectedValue(error)

      await expect(client.update('user', 'non-existent', { name: 'test' })).rejects.toThrow(
        'Entity not found'
      )
    })

    it('should propagate errors from delete()', async () => {
      const error = new Error('Cannot delete')
      mockDbStub.delete.mockRejectedValue(error)

      await expect(client.delete('user', 'protected-id')).rejects.toThrow('Cannot delete')
    })

    it('should propagate network errors', async () => {
      const networkError = new Error('Network request failed')
      mockDbStub.list.mockRejectedValue(networkError)

      await expect(client.list('user')).rejects.toThrow('Network request failed')
    })

    it('should propagate RPC errors', async () => {
      const rpcError = new Error('RPC error: Method not found')
      mockDbStub.search.mockRejectedValue(rpcError)

      await expect(client.search('user', { active: true })).rejects.toThrow('RPC error')
    })
  })

  describe('RDBClient class methods', () => {
    let client: RDBClient

    beforeEach(() => {
      client = new RDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should delegate get() to internal db', async () => {
      const mockEntity: Entity = { id: '1', type: 'user', name: 'Test' }
      mockDbStub.get.mockResolvedValue(mockEntity)

      const result = await client.get('user', '1')

      expect(result).toEqual(mockEntity)
    })

    it('should delegate list() to internal db', async () => {
      mockDbStub.list.mockResolvedValue([])

      const result = await client.list('user', { limit: 5 })

      expect(result).toEqual([])
      expect(mockDbStub.list).toHaveBeenCalledWith('user', { limit: 5 })
    })

    it('should delegate search() to internal db', async () => {
      mockDbStub.search.mockResolvedValue([])

      await client.search('user', { role: 'admin' }, { limit: 10 })

      expect(mockDbStub.search).toHaveBeenCalledWith('user', { role: 'admin' }, { limit: 10 })
    })

    it('should delegate create() to internal db', async () => {
      const mockEntity: Entity = { id: 'new', type: 'user', name: 'New' }
      mockDbStub.create.mockResolvedValue(mockEntity)

      const result = await client.create('user', { name: 'New' }, 'new')

      expect(result).toEqual(mockEntity)
    })

    it('should delegate update() to internal db', async () => {
      const mockEntity: Entity = { id: '1', type: 'user', name: 'Updated' }
      mockDbStub.update.mockResolvedValue(mockEntity)

      const result = await client.update('user', '1', { name: 'Updated' })

      expect(result).toEqual(mockEntity)
    })

    it('should delegate delete() to internal db', async () => {
      mockDbStub.delete.mockResolvedValue(undefined)

      await client.delete('user', '1')

      expect(mockDbStub.delete).toHaveBeenCalledWith('user', '1')
    })

    it('should delegate relate() to internal db', async () => {
      mockDbStub.relate.mockResolvedValue(undefined)

      await client.relate('user', '1', 'follows', 'user', '2', { since: '2024' })

      expect(mockDbStub.relate).toHaveBeenCalledWith('user', '1', 'follows', 'user', '2', {
        since: '2024',
      })
    })

    it('should delegate unrelate() to internal db', async () => {
      mockDbStub.unrelate.mockResolvedValue(undefined)

      await client.unrelate('user', '1', 'follows', 'user', '2')

      expect(mockDbStub.unrelate).toHaveBeenCalledWith('user', '1', 'follows', 'user', '2')
    })

    it('should delegate related() to internal db', async () => {
      mockDbStub.related.mockResolvedValue([])

      await client.related('user', '1', 'follows', { direction: 'both' })

      expect(mockDbStub.related).toHaveBeenCalledWith('user', '1', 'follows', { direction: 'both' })
    })

    it('should delegate traverse() to internal db', async () => {
      mockDbStub.traverse.mockResolvedValue([])

      await client.traverse('org', 'org-1', ['has_dept', 'has_team'], { maxDepth: 3 })

      expect(mockDbStub.traverse).toHaveBeenCalledWith('org', 'org-1', ['has_dept', 'has_team'], {
        maxDepth: 3,
      })
    })
  })

  describe('Multiple database support', () => {
    it('should support multiple databases from same URL', async () => {
      const client1 = createRDBClient({ url: 'https://rdb.example.workers.dev', database: 'db1' })
      const client2 = createRDBClient({ url: 'https://rdb.example.workers.dev', database: 'db2' })

      mockDbStub.get.mockResolvedValue(null)

      await client1.get('user', '1')
      await client2.get('user', '2')

      // Each client should call its own database
      const rpcResult1 = mockedRPC.mock.results[0].value
      const rpcResult2 = mockedRPC.mock.results[1].value

      expect(rpcResult1.db).toHaveBeenCalledWith('db1')
      expect(rpcResult2.db).toHaveBeenCalledWith('db2')
    })
  })

  describe('Connection caching', () => {
    it('should cache database connection across method calls', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
      mockDbStub.get.mockResolvedValue(null)
      mockDbStub.list.mockResolvedValue([])
      mockDbStub.create.mockResolvedValue({ id: '1', type: 'user' })

      // Call multiple methods
      await client.get('user', '1')
      await client.list('user')
      await client.create('user', { name: 'Test' })

      // db() should only be called once
      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).toHaveBeenCalledTimes(1)
    })
  })

  describe('Configuration validation', () => {
    it('should accept valid HTTPS URL', () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
      expect(client).toBeDefined()
      expect(mockedRPC).toHaveBeenCalledWith('https://rdb.example.workers.dev')
    })

    it('should accept valid HTTP URL', () => {
      const client = createRDBClient({ url: 'http://localhost:8787' })
      expect(client).toBeDefined()
      expect(mockedRPC).toHaveBeenCalledWith('http://localhost:8787')
    })

    it('should accept URL with path', () => {
      const client = createRDBClient({ url: 'https://api.example.com/rdb' })
      expect(client).toBeDefined()
      expect(mockedRPC).toHaveBeenCalledWith('https://api.example.com/rdb')
    })

    it('should accept URL with port', () => {
      const client = createRDBClient({ url: 'https://rdb.example.com:8080' })
      expect(client).toBeDefined()
      expect(mockedRPC).toHaveBeenCalledWith('https://rdb.example.com:8080')
    })

    it('should accept empty string database name (uses default)', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev', database: '' })
      mockDbStub.get.mockResolvedValue(null)

      await client.get('user', '1')

      // Empty string should still be passed to db()
      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).toHaveBeenCalledWith('')
    })

    it('should accept database name with special characters', async () => {
      const client = createRDBClient({
        url: 'https://rdb.example.workers.dev',
        database: 'my-db_123',
      })
      mockDbStub.get.mockResolvedValue(null)

      await client.get('user', '1')

      const rpcResult = mockedRPC.mock.results[0].value
      expect(rpcResult.db).toHaveBeenCalledWith('my-db_123')
    })
  })

  describe('Network failure scenarios', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should propagate timeout errors', async () => {
      const timeoutError = new Error('Request timeout')
      timeoutError.name = 'TimeoutError'
      mockDbStub.get.mockRejectedValue(timeoutError)

      await expect(client.get('user', '1')).rejects.toThrow('Request timeout')
    })

    it('should propagate connection refused errors', async () => {
      const connectionError = new Error('Connection refused')
      connectionError.name = 'ConnectionError'
      mockDbStub.list.mockRejectedValue(connectionError)

      await expect(client.list('user')).rejects.toThrow('Connection refused')
    })

    it('should propagate DNS resolution errors', async () => {
      const dnsError = new Error('getaddrinfo ENOTFOUND rdb.invalid.dev')
      mockDbStub.search.mockRejectedValue(dnsError)

      await expect(client.search('user', {})).rejects.toThrow('ENOTFOUND')
    })

    it('should propagate HTTP 500 errors', async () => {
      const serverError = new Error('Internal Server Error')
      mockDbStub.create.mockRejectedValue(serverError)

      await expect(client.create('user', { name: 'test' })).rejects.toThrow('Internal Server Error')
    })

    it('should propagate HTTP 503 errors', async () => {
      const unavailableError = new Error('Service Unavailable')
      mockDbStub.update.mockRejectedValue(unavailableError)

      await expect(client.update('user', '1', {})).rejects.toThrow('Service Unavailable')
    })

    it('should propagate certificate errors', async () => {
      const certError = new Error('unable to verify the first certificate')
      mockDbStub.delete.mockRejectedValue(certError)

      await expect(client.delete('user', '1')).rejects.toThrow('certificate')
    })
  })

  describe('RPC error handling', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should propagate method not found error', async () => {
      const rpcError = new Error('Method not found: db.unknownMethod')
      mockDbStub.get.mockRejectedValue(rpcError)

      await expect(client.get('user', '1')).rejects.toThrow('Method not found')
    })

    it('should propagate invalid params error', async () => {
      const rpcError = new Error('Invalid params: expected string, got number')
      mockDbStub.create.mockRejectedValue(rpcError)

      await expect(client.create('user', { name: 123 as unknown as string })).rejects.toThrow(
        'Invalid params'
      )
    })

    it('should propagate internal RPC errors', async () => {
      const rpcError = new Error('Internal error: database connection failed')
      mockDbStub.list.mockRejectedValue(rpcError)

      await expect(client.list('user')).rejects.toThrow('Internal error')
    })

    it('should handle errors with error code', async () => {
      const codedError = new Error('Entity already exists') as Error & { code: string }
      codedError.code = 'ENTITY_EXISTS'
      mockDbStub.create.mockRejectedValue(codedError)

      await expect(client.create('user', { name: 'test' }, 'existing-id')).rejects.toThrow(
        'Entity already exists'
      )
    })
  })

  describe('Edge cases', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should handle empty type string', async () => {
      mockDbStub.list.mockResolvedValue([])

      await client.list('')

      expect(mockDbStub.list).toHaveBeenCalledWith('', undefined)
    })

    it('should handle type with spaces (though unusual)', async () => {
      mockDbStub.get.mockResolvedValue(null)

      await client.get('user type', '123')

      expect(mockDbStub.get).toHaveBeenCalledWith('user type', '123')
    })

    it('should handle ID with special characters', async () => {
      const mockEntity: Entity = { id: 'id/with:special@chars', type: 'user' }
      mockDbStub.get.mockResolvedValue(mockEntity)

      const result = await client.get('user', 'id/with:special@chars')

      expect(mockDbStub.get).toHaveBeenCalledWith('user', 'id/with:special@chars')
      expect(result).toEqual(mockEntity)
    })

    it('should handle very long type names', async () => {
      const longType = 'a'.repeat(1000)
      mockDbStub.list.mockResolvedValue([])

      await client.list(longType)

      expect(mockDbStub.list).toHaveBeenCalledWith(longType, undefined)
    })

    it('should handle unicode in data', async () => {
      const mockEntity: Entity = {
        id: '1',
        type: 'user',
        name: 'Test',
        bio: 'Hello World! Emoji: \u{1F600} CJK: \u{4E2D}\u{6587}',
      }
      mockDbStub.create.mockResolvedValue(mockEntity)

      const result = await client.create('user', {
        name: 'Test',
        bio: 'Hello World! Emoji: \u{1F600} CJK: \u{4E2D}\u{6587}',
      })

      expect(result.bio).toBe('Hello World! Emoji: \u{1F600} CJK: \u{4E2D}\u{6587}')
    })

    it('should handle null values in data', async () => {
      const mockEntity: Entity = { id: '1', type: 'user', name: 'Test', nickname: null }
      mockDbStub.create.mockResolvedValue(mockEntity)

      const result = await client.create('user', { name: 'Test', nickname: null })

      expect(result.nickname).toBeNull()
    })

    it('should handle undefined options gracefully', async () => {
      mockDbStub.list.mockResolvedValue([])

      // @ts-expect-error Testing with explicit undefined
      await client.list('user', undefined)

      expect(mockDbStub.list).toHaveBeenCalledWith('user', undefined)
    })

    it('should handle large limit values', async () => {
      mockDbStub.list.mockResolvedValue([])

      await client.list('user', { limit: Number.MAX_SAFE_INTEGER })

      expect(mockDbStub.list).toHaveBeenCalledWith('user', { limit: Number.MAX_SAFE_INTEGER })
    })

    it('should handle negative offset (server should validate)', async () => {
      mockDbStub.list.mockResolvedValue([])

      await client.list('user', { offset: -1 })

      // Client passes through; server should validate
      expect(mockDbStub.list).toHaveBeenCalledWith('user', { offset: -1 })
    })

    it('should handle empty relation path for traverse', async () => {
      mockDbStub.traverse.mockResolvedValue([])

      await client.traverse('user', '1', [])

      expect(mockDbStub.traverse).toHaveBeenCalledWith('user', '1', [], undefined)
    })

    it('should handle relation name with special characters', async () => {
      mockDbStub.related.mockResolvedValue([])

      await client.related('user', '1', 'has_many:posts')

      expect(mockDbStub.related).toHaveBeenCalledWith('user', '1', 'has_many:posts', undefined)
    })
  })

  describe('Concurrent operations', () => {
    let client: DBProviderExtended

    beforeEach(() => {
      client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
    })

    it('should handle concurrent get requests', async () => {
      mockDbStub.get.mockImplementation(async (type: string, id: string) => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        return { id, type, name: `Entity ${id}` }
      })

      const results = await Promise.all([
        client.get('user', '1'),
        client.get('user', '2'),
        client.get('user', '3'),
      ])

      expect(results).toHaveLength(3)
      expect(results[0]?.id).toBe('1')
      expect(results[1]?.id).toBe('2')
      expect(results[2]?.id).toBe('3')
    })

    it('should handle concurrent mixed operations', async () => {
      mockDbStub.get.mockResolvedValue({ id: '1', type: 'user' })
      mockDbStub.list.mockResolvedValue([])
      mockDbStub.create.mockResolvedValue({ id: 'new', type: 'user' })

      const [getResult, listResult, createResult] = await Promise.all([
        client.get('user', '1'),
        client.list('user'),
        client.create('user', { name: 'New' }),
      ])

      expect(getResult?.id).toBe('1')
      expect(listResult).toEqual([])
      expect(createResult.id).toBe('new')
    })

    it('should handle partial failures in concurrent requests', async () => {
      mockDbStub.get.mockResolvedValueOnce({ id: '1', type: 'user' })
      mockDbStub.get.mockRejectedValueOnce(new Error('Entity not found'))
      mockDbStub.get.mockResolvedValueOnce({ id: '3', type: 'user' })

      const results = await Promise.allSettled([
        client.get('user', '1'),
        client.get('user', '2'),
        client.get('user', '3'),
      ])

      expect(results[0].status).toBe('fulfilled')
      expect(results[1].status).toBe('rejected')
      expect(results[2].status).toBe('fulfilled')
    })
  })

  describe('Type safety (compile-time checks)', () => {
    it('should accept valid Entity type', () => {
      // This is primarily a compile-time check
      const entity: Entity = {
        id: '1',
        type: 'user',
        customField: 'value',
        nestedObject: { key: 'value' },
        numberField: 42,
        booleanField: true,
        arrayField: [1, 2, 3],
      }

      expect(entity.id).toBe('1')
      expect(entity.type).toBe('user')
    })

    it('should accept ListOptions type', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
      mockDbStub.list.mockResolvedValue([])

      // These should all compile correctly
      await client.list('user')
      await client.list('user', {})
      await client.list('user', { limit: 10 })
      await client.list('user', { limit: 10, offset: 0 })
      await client.list('user', { orderBy: 'id' })
      await client.list('user', { order: 'asc' })
      await client.list('user', { order: 'desc' })
      await client.list('user', { limit: 10, offset: 0, orderBy: 'created_at', order: 'desc' })

      expect(mockDbStub.list).toHaveBeenCalledTimes(8)
    })

    it('should accept Filter type with operators', async () => {
      const client = createRDBClient({ url: 'https://rdb.example.workers.dev' })
      mockDbStub.search.mockResolvedValue([])

      // These should all compile correctly
      await client.search('product', { price: { $gt: 100 } })
      await client.search('product', { price: { $gte: 100 } })
      await client.search('product', { price: { $lt: 100 } })
      await client.search('product', { price: { $lte: 100 } })
      await client.search('product', { category: { $in: ['a', 'b'] } })
      await client.search('product', { category: { $nin: ['c', 'd'] } })
      await client.search('product', { name: { $regex: '^Test' } })
      await client.search('product', { deleted: { $exists: false } })
      await client.search('product', { status: { $eq: 'active' } })
      await client.search('product', { status: { $ne: 'deleted' } })

      expect(mockDbStub.search).toHaveBeenCalledTimes(10)
    })
  })
})
