import { z } from "zod";
import { router, publicProcedure } from "@/src/server/trpc";
import { getCachedAnalytics, getCacheMetrics } from "@/src/server/services/cache";

export const appRouter = router({
  analytics: publicProcedure
    .input(z.object({ storeId: z.string().min(1), dateFrom: z.coerce.date(), dateTo: z.coerce.date() }))
    .query(({ input }) => getCachedAnalytics(input)),

  metrics: publicProcedure
    .query(() => getCacheMetrics()),
});

export type AppRouter = typeof appRouter;
