import { z } from "zod";
import { router, publicProcedure } from "@/src/server/trpc";
import { getCachedAnalytics, getCacheMetrics, invalidateStoreCache, invalidateRealtimeCache, invalidateStableCache } from "@/src/server/services/cache";

export const appRouter = router({
  analytics: publicProcedure
    .input(z.object({ storeId: z.string().min(1), dateFrom: z.coerce.date(), dateTo: z.coerce.date() }))
    .query(({ input }) => getCachedAnalytics(input)),

  metrics: publicProcedure
    .query(() => getCacheMetrics()),

  invalidateCache: publicProcedure
    .input(z.object({ storeId: z.string().min(1) }))
    .mutation(({ input }) => invalidateStoreCache(input.storeId)),

  invalidateRealtimeCache: publicProcedure
    .input(z.object({ storeId: z.string().min(1) }))
    .mutation(({ input }) => invalidateRealtimeCache(input.storeId)),

  invalidateStableCache: publicProcedure
    .input(z.object({ storeId: z.string().min(1) }))
    .mutation(({ input }) => invalidateStableCache(input.storeId)),
});

export type AppRouter = typeof appRouter;
