# Redis Caching Demo — Analytics API

A Next.js app demonstrating a two-strategy Redis caching layer on top of a slow analytics API backed by MySQL.

---

## What it does

Simulates an analytics backend where queries are expensive (8–12s for revenue data, 2–4s for carrier data). Redis caching reduces repeat queries to under 100ms, with different TTL strategies per data type and three distinct cache scenarios.

---

## Stack

- **Next.js 16** (App Router, TypeScript)
- **tRPC v11** — typed API procedures
- **Drizzle ORM** — MySQL queries (XAMPP / any MySQL 8)
- **ioredis** — Redis client with graceful degradation
- **Tailwind CSS** — dashboard UI

---

## Setup

### 1. Prerequisites

- Node.js 18+
- Docker (for Redis) or a local Redis installation
- MySQL running locally (XAMPP or similar)

### 2. Redis

A `docker-compose.yml` is included. Start Redis with:

```bash
docker compose up -d
```

Verify it's up:

```bash
redis-cli ping   # → PONG
```

To stop:

```bash
docker compose down
```

### 4. Install

```bash
pnpm install
```

### 5. Environment

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

```env
REDIS_URL=redis://localhost:6379

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=rdscache
```

### 6. Database

A test dump is included at `dump-rdscache.sql`. Import it directly:

```bash
mysql -u root -p < dump-rdscache.sql
```

> **Note:** the dump targets the database name `rdscache`. Make sure `DB_NAME` in your `.env.local` matches — either update the env var to `rdscache` or rename the database after importing.

Alternatively, create the schema manually:

```sql
CREATE DATABASE rdscache;
USE rdscache;

CREATE TABLE orders (
  id INT PRIMARY KEY,
  store_id VARCHAR(20) NOT NULL,
  created_at DATETIME NOT NULL,
  total DECIMAL(10,2) NOT NULL
);

CREATE TABLE order_items (
  id INT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id VARCHAR(10) NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL
);

CREATE TABLE shipping (
  id INT PRIMARY KEY,
  order_id INT NOT NULL,
  carrier VARCHAR(10) NOT NULL,
  tracking_number VARCHAR(40) NOT NULL,
  status VARCHAR(20) NOT NULL
);
```

### 7. Run

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Caching architecture

### Two-strategy TTL

| Strategy | TTL | Data                                  | Tables                  |
|----------|-----|---------------------------------------|-------------------------|
| Realtime | 60s | Carrier breakdown by status           | `orders`, `shipping`    |
| Stable   | 1hr | Revenue overview, by product, by date | `orders`, `order_items` |

Cache key format: `analytics:{type}:{storeId}:{dateFrom}:{dateTo}`

### Three cache scenarios

```
Request
  ├── FULL HIT      — both keys in Redis → return immediately (<100ms)
  ├── PARTIAL HIT   — stable cached, realtime expired → refetch carrier only (~3s)
  └── FULL MISS     — neither cached → fetch both from DB (~10s), write both to Redis
```

The partial hit is the key insight: since stable data (revenue aggregates) changes far less often than carrier status, it gets a 60× longer TTL. When only the realtime key expires, we avoid re-running the expensive stable query.

### Cache invalidation

Three invalidation strategies are exposed:

1. **TTL expiry** — automatic, built into every write
2. **Full invalidation** — clears all keys for a store (`analytics:*:{storeId}:*`)
3. **Selective invalidation** — clears only realtime keys or only stable keys per store

### Graceful degradation

If Redis is unavailable, the app falls through to the raw DB queries on every request. No crash, no error surface to the user — just slower responses.

### Metrics

Hits, misses, partial hits, avg response time, and a DB call log are stored in a `globalThis` in-memory singleton — intentionally not in Redis, so observability works even when the cache is down.

---

## API endpoints

| Method  | Path              | Description                                                             |
|---------|-------------------|-------------------------------------------------------------------------|
| GET     | `/api/analytics`  | Main analytics query (cached)                                           |
| GET     | `/api/metrics`    | Cache hit/miss counters                                                 |
| GET     | `/api/db-calls`   | Last 20 DB queries with timing                                          |
| POST    | `/api/invalidate` | Invalidate cache (`{ storeId, type: "all" \| "realtime" \| "stable" }`) |

tRPC procedures also available at `/api/trpc/*`.

---

## Trade-offs

**Two separate cache keys vs one combined key** — splitting realtime and stable into separate Redis keys adds a small overhead (two `GET` calls per request instead of one) but enables the partial hit scenario. Without it, any expiry forces a full re-query of both datasets.

**In-memory metrics vs Redis counters** — Redis counters would survive server restarts and scale across multiple instances. In-memory is simpler and always available. For a single-process demo, in-memory is the right call.

**`redis.keys()` for invalidation vs a secondary index** — `KEYS` is O(N) and blocks Redis in production. For a demo with a small keyspace it's fine. In production, the pattern would be a Redis Set per store holding the cache keys, allowing O(1) targeted deletes.

---

## Future improvements

**Per-table cache keys** — currently `getStableData` and `getRealtimeData` each bundle multiple tables into one cache entry. Splitting further (e.g. `analytics:orders`, `analytics:order_items`, `analytics:shipping` as independent keys) would allow invalidating a single table's data without touching the rest. The trade-off is more Redis round-trips per request and more complex assembly logic when only some keys are populated.

**Partial date range caching** — today the cache key covers the entire requested range (`dateFrom → dateTo`). A query for Jan–Dec and a query for Jan–Jun are two separate cache entries with no overlap. A smarter approach would decompose the range into fixed buckets (e.g. by month or week), cache each bucket independently, and assemble the result from cached sub-ranges plus DB fetches for only the missing buckets. This cuts DB load significantly for large overlapping ranges but adds meaningful complexity: the key structure, the partial assembly, and invalidation all need to be bucket-aware.
