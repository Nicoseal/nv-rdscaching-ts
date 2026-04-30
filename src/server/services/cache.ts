import { redis } from "@/src/lib/redis";
import { getStableData, getRealtimeData, type OrderAnalyticsInput, type AnalyticsResult } from "@/src/server/data/orders";
import { recordHit, recordMiss, recordPartialHit, recordResponseTime, recordDbCall, getMetrics, getDbCallLog } from "@/src/server/services/metrics";

// Strategy A — carrier
const REALTIME_TTL = 60;
// Strategy B — revenue data
const STABLE_TTL = 3600;

function cacheKey(type: "realtime" | "stable", input: OrderAnalyticsInput) {
  const from = input.dateFrom.toISOString().slice(0, 10);
  const to = input.dateTo.toISOString().slice(0, 10);
  return `analytics:${type}:${input.storeId}:${from}:${to}`;
}

export async function getCachedAnalytics(input: OrderAnalyticsInput): Promise<AnalyticsResult> {
  const start = Date.now();
  const storeId = input.storeId;
  const dateFrom = input.dateFrom.toISOString().slice(0, 10);
  const dateTo = input.dateTo.toISOString().slice(0, 10);

  try {
    const [realtimeRaw, stableRaw] = await Promise.all([
      redis.get(cacheKey("realtime", input)),
      redis.get(cacheKey("stable", input)),
    ]);

    // Full hit
    if (realtimeRaw && stableRaw) {
      console.log("[cache] FULL HIT");
      recordHit(Date.now() - start);
      return { ...JSON.parse(stableRaw), ...JSON.parse(realtimeRaw), computedAt: new Date() };
    }

    // Partial hit — stable cached, only realtime expired
    if (!realtimeRaw && stableRaw) {
      console.log("[cache] PARTIAL HIT — refreshing realtime only");
      recordPartialHit();
      const realtime = await getRealtimeData(input);
      const elapsed = Date.now() - start;
      recordResponseTime(elapsed);
      recordDbCall("partial_hit", "realtime", storeId, dateFrom, dateTo, elapsed);
      await redis.setex(cacheKey("realtime", input), REALTIME_TTL, JSON.stringify(realtime));
      return { ...JSON.parse(stableRaw), ...realtime, computedAt: new Date() };
    }
  } catch (err) {
    console.error("[cache] Redis error:", err);
  }

  // Full miss — compute both
  console.log("[cache] FULL MISS — querying DB");
  recordMiss();
  const [stable, realtime] = await Promise.all([getStableData(input), getRealtimeData(input)]);
  const elapsed = Date.now() - start;
  recordResponseTime(elapsed);
  recordDbCall("full_miss", "both", storeId, dateFrom, dateTo, elapsed);

  try {
    await Promise.all([
      redis.setex(cacheKey("realtime", input), REALTIME_TTL, JSON.stringify(realtime)),
      redis.setex(cacheKey("stable", input), STABLE_TTL, JSON.stringify(stable)),
    ]);
  } catch {
    // Redis down — continue without caching
  }

  return { ...stable, ...realtime, computedAt: new Date() };
}

export async function invalidateStoreCache(storeId: string) {
  try {
    const keys = await redis.keys(`analytics:*:${storeId}:*`);
    if (keys.length) await redis.del(...keys);
    return { deleted: keys.length };
  } catch {
    return { deleted: 0 };
  }
}

export async function invalidateRealtimeCache(storeId: string) {
  try {
    const keys = await redis.keys(`analytics:realtime:${storeId}:*`);
    if (keys.length) await redis.del(...keys);
    return { deleted: keys.length };
  } catch {
    return { deleted: 0 };
  }
}

export async function invalidateStableCache(storeId: string) {
  try {
    const keys = await redis.keys(`analytics:stable:${storeId}:*`);
    if (keys.length) await redis.del(...keys);
    return { deleted: keys.length };
  } catch {
    return { deleted: 0 };
  }
}

export { getMetrics as getCacheMetrics, getDbCallLog };
