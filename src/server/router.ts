import { z } from "zod";
import { router, publicProcedure } from "@/src/server/trpc";
import { getStableData, getRealtimeData } from "@/src/server/data/orders";

export const appRouter = router({
  analytics: publicProcedure
    .input(z.object({ storeId: z.string().min(1), dateFrom: z.coerce.date(), dateTo: z.coerce.date() }))
    .query(async ({ input }) => {
      const [stable, realtime] = await Promise.all([getStableData(input), getRealtimeData(input)]);
      return { ...stable, ...realtime, computedAt: new Date() };
    }),
});

export type AppRouter = typeof appRouter;
