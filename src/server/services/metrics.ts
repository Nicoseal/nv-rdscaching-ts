export type DbCall = {
  ts: string;
  trigger: "full_miss" | "partial_hit";
  tables: string[];
  storeId: string;
  dateFrom: string;
  dateTo: string;
  elapsedMs: number;
};

type Store = {
  hits: number;
  misses: number;
  partialHits: number;
  requests: number;
  totalMs: number;
  dbCallLog: DbCall[];
};

const g = globalThis as unknown as { __metricsStore?: Store };

if (!g.__metricsStore) {
  g.__metricsStore = { hits: 0, misses: 0, partialHits: 0, requests: 0, totalMs: 0, dbCallLog: [] };
}

const store = g.__metricsStore;

export function recordHit(elapsedMs: number) {
  store.hits++;
  store.requests++;
  store.totalMs += elapsedMs;
}

export function recordMiss() {
  store.misses++;
  store.requests++;
}

export function recordPartialHit() {
  store.partialHits++;
  store.requests++;
}

export function recordResponseTime(elapsedMs: number) {
  store.totalMs += elapsedMs;
}

const TABLES: Record<"both" | "realtime", string[]> = {
  both: ["orders", "order_items", "shipping"],
  realtime: ["orders", "shipping"],
};

export function recordDbCall(
  trigger: "full_miss" | "partial_hit",
  type: "both" | "realtime",
  storeId: string,
  dateFrom: string,
  dateTo: string,
  elapsedMs: number,
) {
  store.dbCallLog.unshift({
    ts: new Date().toISOString(),
    trigger,
    tables: TABLES[type],
    storeId,
    dateFrom,
    dateTo,
    elapsedMs,
  });
  if (store.dbCallLog.length > 20) store.dbCallLog.length = 20;
}

export function getMetrics() {
  const { hits, misses, partialHits, requests, totalMs } = store;
  return {
    hits,
    misses,
    partialHits,
    hitRate: requests > 0 ? Math.round((hits / requests) * 10000) / 100 : 0,
    avgResponseMs: requests > 0 ? Math.round(totalMs / requests) : 0,
  };
}

export function getDbCallLog(): DbCall[] {
  return store.dbCallLog;
}
