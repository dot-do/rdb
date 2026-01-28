/**
 * RPC Client for @dotdo/rdb
 *
 * Uses rpc.do for type-safe remote access to RDB
 */

import { RPC } from 'rpc.do'
import type {
  Entity,
  ListOptions,
  Filter,
  SearchOptions,
  RelatedOptions,
  TraverseOptions,
  DBProviderExtended,
} from './types.js'
import type { RDBWorker } from './worker.js'

/**
 * RDB Client configuration
 */
export interface RDBClientConfig {
  /** RDB worker URL (e.g., 'rdb.your-domain.workers.dev') */
  url: string
  /** Database name (default: 'default') */
  database?: string
}

/**
 * Create an RDB client for remote access
 */
export function createRDBClient(config: RDBClientConfig): DBProviderExtended {
  const { url, database = 'default' } = config

  // Create RPC client
  const client = RPC<RDBWorker>(url)

  // Lazily get the database stub
  let dbPromise: Promise<DBProviderExtended> | null = null
  const getDb = () => {
    if (!dbPromise) {
      dbPromise = Promise.resolve(client.db(database)) as unknown as Promise<DBProviderExtended>
    }
    return dbPromise
  }

  return {
    async get(type: string, id: string): Promise<Entity | null> {
      const db = await getDb()
      return db.get(type, id)
    },

    async list(type: string, options?: ListOptions): Promise<Entity[]> {
      const db = await getDb()
      return db.list(type, options)
    },

    async search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]> {
      const db = await getDb()
      return db.search(type, filter, options)
    },

    async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
      const db = await getDb()
      return db.create(type, data, id)
    },

    async update(type: string, id: string, data: Record<string, unknown>): Promise<Entity> {
      const db = await getDb()
      return db.update(type, id, data)
    },

    async delete(type: string, id: string): Promise<void> {
      const db = await getDb()
      return db.delete(type, id)
    },

    async relate(
      fromType: string,
      fromId: string,
      relation: string,
      toType: string,
      toId: string,
      metadata?: Record<string, unknown>
    ): Promise<void> {
      const db = await getDb()
      return db.relate(fromType, fromId, relation, toType, toId, metadata)
    },

    async unrelate(
      fromType: string,
      fromId: string,
      relation: string,
      toType: string,
      toId: string
    ): Promise<void> {
      const db = await getDb()
      return db.unrelate(fromType, fromId, relation, toType, toId)
    },

    async related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]> {
      const db = await getDb()
      return db.related(type, id, relation, options)
    },

    async traverse(type: string, id: string, relations: string[], options?: TraverseOptions): Promise<Entity[]> {
      const db = await getDb()
      return db.traverse(type, id, relations, options)
    },
  }
}

/**
 * RDB Client class for object-oriented usage
 */
export class RDBClient implements DBProviderExtended {
  private db: ReturnType<typeof createRDBClient>

  constructor(config: RDBClientConfig) {
    this.db = createRDBClient(config)
  }

  async get(type: string, id: string): Promise<Entity | null> {
    return this.db.get(type, id)
  }

  async list(type: string, options?: ListOptions): Promise<Entity[]> {
    return this.db.list(type, options)
  }

  async search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]> {
    return this.db.search(type, filter, options)
  }

  async create(type: string, data: Record<string, unknown>, id?: string): Promise<Entity> {
    return this.db.create(type, data, id)
  }

  async update(type: string, id: string, data: Record<string, unknown>): Promise<Entity> {
    return this.db.update(type, id, data)
  }

  async delete(type: string, id: string): Promise<void> {
    return this.db.delete(type, id)
  }

  async relate(
    fromType: string,
    fromId: string,
    relation: string,
    toType: string,
    toId: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    return this.db.relate(fromType, fromId, relation, toType, toId, metadata)
  }

  async unrelate(fromType: string, fromId: string, relation: string, toType: string, toId: string): Promise<void> {
    return this.db.unrelate(fromType, fromId, relation, toType, toId)
  }

  async related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]> {
    return this.db.related(type, id, relation, options)
  }

  async traverse(type: string, id: string, relations: string[], options?: TraverseOptions): Promise<Entity[]> {
    return this.db.traverse(type, id, relations, options)
  }
}
