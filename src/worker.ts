/**
 * Worker exports for @dotdo/rdb
 *
 * Provides WorkerEntrypoint and DurableObject with RpcTarget
 * for remote access via rpc.do
 */

import { DurableObject, WorkerEntrypoint, RpcTarget } from 'cloudflare:workers'
import type {
  Entity,
  ListOptions,
  Filter,
  SearchOptions,
  RelatedOptions,
  TraverseOptions,
  DBProviderExtended,
} from './types.js'
import { RDB } from './rdb.js'

/**
 * Environment bindings
 */
export interface Env {
  RDB: DurableObjectNamespace<RDBObject>
}

/**
 * RDB Durable Object - stores data in DO SQLite
 */
export class RDBObject extends DurableObject<Env> implements DBProviderExtended {
  private rdb: RDB

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // ctx.storage.sql is Cloudflare's SqlStorage which is compatible with our SqlStorage interface
    this.rdb = new RDB(ctx.storage.sql)
  }

  async get(type: string, id: string): Promise<Entity | null> {
    return this.rdb.get(type, id)
  }

  async list(type: string, options?: ListOptions): Promise<Entity[]> {
    return this.rdb.list(type, options)
  }

  async search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]> {
    return this.rdb.search(type, filter, options)
  }

  async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
    return this.rdb.create(type, data, id)
  }

  async update(type: string, id: string, data: Record<string, unknown>): Promise<Entity> {
    return this.rdb.update(type, id, data)
  }

  async delete(type: string, id: string): Promise<void> {
    return this.rdb.delete(type, id)
  }

  async relate(
    fromType: string,
    fromId: string,
    relation: string,
    toType: string,
    toId: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    return this.rdb.relate(fromType, fromId, relation, toType, toId, metadata)
  }

  async unrelate(fromType: string, fromId: string, relation: string, toType: string, toId: string): Promise<void> {
    return this.rdb.unrelate(fromType, fromId, relation, toType, toId)
  }

  async related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]> {
    return this.rdb.related(type, id, relation, options)
  }

  async traverse(type: string, id: string, relations: string[], options?: TraverseOptions): Promise<Entity[]> {
    return this.rdb.traverse(type, id, relations, options)
  }
}

/**
 * RDB API - RpcTarget for external access
 */
export class RDBAPI extends RpcTarget implements DBProviderExtended {
  private stub: DurableObjectStub<RDBObject>

  constructor(stub: DurableObjectStub<RDBObject>) {
    super()
    this.stub = stub
  }

  async get(type: string, id: string): Promise<Entity | null> {
    return this.stub.get(type, id)
  }

  async list(type: string, options?: ListOptions): Promise<Entity[]> {
    return this.stub.list(type, options)
  }

  async search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]> {
    return this.stub.search(type, filter, options)
  }

  async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
    return this.stub.create(type, data, id)
  }

  async update(type: string, id: string, data: Record<string, unknown>): Promise<Entity> {
    return this.stub.update(type, id, data)
  }

  async delete(type: string, id: string): Promise<void> {
    return this.stub.delete(type, id)
  }

  async relate(
    fromType: string,
    fromId: string,
    relation: string,
    toType: string,
    toId: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    return this.stub.relate(fromType, fromId, relation, toType, toId, metadata)
  }

  async unrelate(fromType: string, fromId: string, relation: string, toType: string, toId: string): Promise<void> {
    return this.stub.unrelate(fromType, fromId, relation, toType, toId)
  }

  async related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]> {
    return this.stub.related(type, id, relation, options)
  }

  async traverse(type: string, id: string, relations: string[], options?: TraverseOptions): Promise<Entity[]> {
    return this.stub.traverse(type, id, relations, options)
  }
}

/**
 * RDB Worker - provides RPC access to database
 */
export class RDBWorker extends WorkerEntrypoint<Env> {
  /**
   * Get database stub by name
   */
  db(name = 'default'): DurableObjectStub<RDBObject> {
    const id = this.env.RDB.idFromName(name)
    return this.env.RDB.get(id)
  }

  /**
   * HTTP handler for REST API
   */
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    // Parse path: /:database/:type/:id?
    const parts = path.split('/').filter(Boolean)
    const dbName = parts[0] || 'default'
    const type = parts[1]
    const id = parts[2]

    const db = this.db(dbName)

    try {
      switch (request.method) {
        case 'GET': {
          if (id) {
            const entity = await db.get(type, id)
            if (!entity) {
              return new Response(JSON.stringify({ error: 'Not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' },
              })
            }
            return new Response(JSON.stringify(entity), {
              headers: { 'Content-Type': 'application/json' },
            })
          } else {
            const options: ListOptions = {
              limit: parseInt(url.searchParams.get('limit') || '100'),
              offset: parseInt(url.searchParams.get('offset') || '0'),
              orderBy: url.searchParams.get('orderBy') || 'created_at',
              order: (url.searchParams.get('order') as 'asc' | 'desc') || 'desc',
            }
            const entities = await db.list(type, options)
            return new Response(JSON.stringify(entities), {
              headers: { 'Content-Type': 'application/json' },
            })
          }
        }

        case 'POST': {
          const data = await request.json() as Record<string, unknown>
          const entity = await db.create(type, data)
          return new Response(JSON.stringify(entity), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        case 'PUT':
        case 'PATCH': {
          if (!id) {
            return new Response(JSON.stringify({ error: 'ID required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            })
          }
          const data = await request.json() as Record<string, unknown>
          const entity = await db.update(type, id, data)
          return new Response(JSON.stringify(entity), {
            headers: { 'Content-Type': 'application/json' },
          })
        }

        case 'DELETE': {
          if (!id) {
            return new Response(JSON.stringify({ error: 'ID required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            })
          }
          await db.delete(type, id)
          return new Response(null, { status: 204 })
        }

        default:
          return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers: { 'Content-Type': 'application/json' },
          })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return new Response(JSON.stringify({ error: message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }
  }
}

// Default export for Cloudflare Workers
export default RDBWorker
