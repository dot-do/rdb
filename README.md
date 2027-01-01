# @dotdo/rdb

> Simple relational database with `_data` and `_rels` tables for Cloudflare Workers

[![npm version](https://badge.fury.io/js/%40dotdo%2Frdb.svg)](https://www.npmjs.com/package/@dotdo/rdb)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Why rdb?

There are many databases. Each has pros and cons. **rdb** is intentionally simple:

- **~2,000 lines of code** - readable, maintainable, hackable
- **Two tables** - `_data` for entities, `_rels` for relationships
- **Multiple backends** - DO SQLite, D1, or any SQLite-compatible store
- **RPC-ready** - works via service bindings or rpc.do from anywhere

rdb is designed to be a **foundation** for higher-level abstractions like [ai-database](https://github.com/ai-primitives/primitives.org.ai/tree/main/packages/ai-database) which adds AI features (cascading generation, NL queries, semantic search) on top.

## Installation

```bash
npm install @dotdo/rdb
# or
pnpm add @dotdo/rdb
```

## Quick Start

### Inside a Durable Object (sync mode)

```typescript
import { RDB } from '@dotdo/rdb'

export class MyDO extends DurableObject {
  private db: RDB

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.db = new RDB(ctx.storage.sql) // sync SQLite access
  }

  async createUser(data: { name: string; email: string }) {
    return this.db.create('User', data)
  }

  async getUser(id: string) {
    return this.db.get('User', id)
  }

  async getUserPosts(userId: string) {
    return this.db.related('User', userId, 'posts')
  }
}
```

### From a Worker (via RPC)

```typescript
import { createRDBClient } from '@dotdo/rdb/client'

export default {
  async fetch(request: Request, env: Env) {
    // Connect to RDB Durable Object via service binding
    const db = createRDBClient(env.RDB)

    // Or connect via rpc.do
    const db = createRDBClient('https://rdb.example.workers.dev')

    const users = await db.list('User', { limit: 10 })
    return Response.json(users)
  }
}
```

### With D1

```typescript
import { D1RDB } from '@dotdo/rdb/d1'

export default {
  async fetch(request: Request, env: Env) {
    const db = new D1RDB(env.DB) // D1 binding

    const user = await db.create('User', { name: 'Alice' })
    return Response.json(user)
  }
}
```

## Schema

rdb uses two tables:

```sql
-- Entities (typed JSON documents)
CREATE TABLE _data (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_data_type ON _data(type);
CREATE INDEX idx_data_created ON _data(created_at);

-- Relationships (explicit graph edges)
CREATE TABLE _rels (
  from_id TEXT NOT NULL,
  relation TEXT NOT NULL,
  to_id TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (from_id, relation, to_id)
);
CREATE INDEX idx_rels_to ON _rels(to_id, relation);
CREATE INDEX idx_rels_relation ON _rels(relation);
```

## API Reference

### Entity Operations

```typescript
// Create
const user = await db.create('User', { name: 'Alice', email: 'alice@example.com' })
// => { id: 'usr_abc123', type: 'User', name: 'Alice', email: 'alice@example.com', ... }

// Create with custom ID
const user = await db.create('User', { name: 'Bob' }, 'custom-id')

// Get by ID
const user = await db.get('User', 'usr_abc123')

// Update
const updated = await db.update('User', 'usr_abc123', { name: 'Alice Smith' })

// Delete
await db.delete('User', 'usr_abc123')

// List by type
const users = await db.list('User', {
  limit: 10,
  offset: 0,
  orderBy: 'created_at',
  order: 'desc'
})

// Search with filters
const admins = await db.search('User', {
  role: 'admin',
  status: { $in: ['active', 'pending'] }
})
```

### Relationship Operations

```typescript
// Create relationship
await db.relate('User', userId, 'posts', 'Post', postId)

// With metadata
await db.relate('User', userId, 'follows', 'User', targetId, {
  since: new Date().toISOString()
})

// Get related entities
const posts = await db.related('User', userId, 'posts')
const followers = await db.related('User', userId, 'follows', { direction: 'incoming' })

// Remove relationship
await db.unrelate('User', userId, 'posts', 'Post', postId)

// Graph traversal
const friendsOfFriends = await db.traverse('User', userId, ['follows', 'follows'])
```

### Filter Operators

rdb supports MongoDB-style filter operators:

```typescript
await db.search('User', {
  age: { $gte: 18, $lt: 65 },
  role: { $in: ['admin', 'moderator'] },
  email: { $ne: null },
  name: { $regex: '^A' },
  'profile.verified': true  // nested path
})
```

| Operator | Description |
|----------|-------------|
| `$eq` | Equal (default) |
| `$ne` | Not equal |
| `$gt` | Greater than |
| `$gte` | Greater than or equal |
| `$lt` | Less than |
| `$lte` | Less than or equal |
| `$in` | In array |
| `$nin` | Not in array |
| `$regex` | Regular expression |
| `$exists` | Field exists |

## Deployment Modes

### Mode 1: Durable Object (recommended)

Best for: Single-tenant, per-user databases, real-time sync

```typescript
// wrangler.toml
[[durable_objects.bindings]]
name = "RDB"
class_name = "RDBDO"

// worker.ts
import { RDBDO } from '@dotdo/rdb/worker'
export { RDBDO }

export default {
  async fetch(request: Request, env: Env) {
    const id = env.RDB.idFromName('default')
    const stub = env.RDB.get(id)
    const db = createRDBClient(stub)
    // ...
  }
}
```

### Mode 2: D1

Best for: Multi-tenant, shared databases, serverless scale

```typescript
// wrangler.toml
[[d1_databases]]
binding = "DB"
database_name = "my-rdb"
database_id = "xxx"

// worker.ts
import { D1RDB } from '@dotdo/rdb/d1'

export default {
  async fetch(request: Request, env: Env) {
    const db = new D1RDB(env.DB)
    // ...
  }
}
```

### Mode 3: Remote via rpc.do

Best for: Cross-worker access, external clients

```typescript
import { createRDBClient } from '@dotdo/rdb/client'

// From another worker
const db = createRDBClient('https://my-rdb.workers.dev')

// With auth
const db = createRDBClient('https://my-rdb.workers.dev', {
  auth: 'Bearer token'
})
```

## DBProvider Interface

rdb implements the `DBProvider` interface, making it compatible with [ai-database](https://github.com/ai-primitives/primitives.org.ai/tree/main/packages/ai-database) and other abstractions:

```typescript
interface DBProvider {
  get(type: string, id: string): Promise<Entity | null>
  list(type: string, options?: ListOptions): Promise<Entity[]>
  search(type: string, filter: Filter, options?: SearchOptions): Promise<Entity[]>
  create(type: string, data: object, id?: string): Promise<Entity>
  update(type: string, id: string, data: object): Promise<Entity>
  delete(type: string, id: string): Promise<void>
  relate(fromType: string, fromId: string, relation: string, toType: string, toId: string, metadata?: object): Promise<void>
  unrelate(fromType: string, fromId: string, relation: string, toType: string, toId: string): Promise<void>
  related(type: string, id: string, relation: string, options?: RelatedOptions): Promise<Entity[]>
}
```

## Integration with ai-database

Use rdb as the storage backend for [ai-database](https://github.com/ai-primitives/primitives.org.ai/tree/main/packages/ai-database) to get schema-first operations with relationship operators:

```typescript
import { setProvider, DB } from 'ai-database'
import { RDB } from '@dotdo/rdb'

// Create adapter (see ai-database docs for full adapter code)
class RDBProviderAdapter {
  constructor(sqlStorage: SqlStorage) {
    this.rdb = new RDB(sqlStorage)
  }
  // ... implement DBProvider interface
}

// In your Durable Object
export class MyDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    setProvider(new RDBProviderAdapter(ctx.storage.sql))
  }
}

// Use ai-database schema with exact operators
const { db } = DB({
  Post: { title: 'string', author: '->Author.posts' },
  Author: { name: 'string' },
})

const author = await db.Author.create({ name: 'Alice' })
const post = await db.Post.create({ title: 'Hello', author: author.$id })
```

**Note**: rdb does not support semantic search. Use exact operators (`->`, `<-`) instead of fuzzy operators (`~>`, `<~`), or use MemoryProvider for semantic matching.

## Why Not...?

| Database | Why rdb instead |
|----------|-----------------|
| **D1 raw** | rdb adds typed entities, relationships, filters |
| **Turso** | rdb is simpler, no external service needed |
| **PlanetScale** | rdb runs at the edge, no cold starts |
| **Prisma** | rdb is 100x smaller, edge-native |
| **db4** | rdb is simpler when you don't need Iceberg scale |
| **graphdb** | rdb is simpler when you don't need RDF semantics |

## Roadmap

- [x] Core `_data` and `_rels` schema
- [x] DO SQLite backend
- [x] D1 backend
- [x] RPC client via rpc.do
- [ ] Full-text search (FTS5)
- [ ] Events/audit log (`_events` table)
- [ ] Migrations system
- [ ] CLI tools

## License

MIT © [dot-do](https://dotdo.dev)
