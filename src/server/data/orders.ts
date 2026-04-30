import { db } from "@/src/lib/db";
import { orders, orderItems, shipping } from "@/src/lib/schema";
import { eq, gte, lte, and, inArray } from "drizzle-orm";

export type OrderAnalyticsInput = {
  storeId: string;
  dateFrom: Date;
  dateTo: Date;
};

// Stable - revenue data
export async function getStableData(input: OrderAnalyticsInput) {
  await new Promise((resolve) => setTimeout(resolve, 8000 + Math.random() * 4000));

  const rows = await db
    .select()
    .from(orders)
    .where(and(eq(orders.storeId, input.storeId), gte(orders.createdAt, input.dateFrom), lte(orders.createdAt, input.dateTo)));

  if (!rows.length) {
    return {
      overview: { totalOrders: 0, totalRevenue: 0, avgOrderValue: 0, period: { from: input.dateFrom, to: input.dateTo } },
      revenueByDate: [] as { date: string; revenue: number }[],
      revenueByProduct: [] as { productId: string; totalRevenue: number; totalQuantity: number; orderCount: number }[],
    };
  }

  const ids = rows.map((o) => o.id);
  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, ids));

  const totalRevenue = round(rows.reduce((s, o) => s + parseFloat(o.total), 0));
  const totalOrders = rows.length;

  const revenueByDate = Object.entries(
    rows.reduce<Record<string, number>>((acc, o) => {
      const day = o.createdAt.toISOString().slice(0, 10);
      return { ...acc, [day]: round((acc[day] ?? 0) + parseFloat(o.total)) };
    }, {})
  )
    .map(([date, revenue]) => ({ date, revenue }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const productMap = items.reduce<Record<string, { qty: number; revenue: number; orders: number }>>(
    (acc, item) => {
      const rev = parseFloat(item.unitPrice) * item.quantity;
      const prev = acc[item.productId];
      return {
        ...acc,
        [item.productId]: prev
          ? { qty: prev.qty + item.quantity, revenue: round(prev.revenue + rev), orders: prev.orders + 1 }
          : { qty: item.quantity, revenue: round(rev), orders: 1 },
      };
    },
    {}
  );

  return {
    overview: { totalOrders, totalRevenue, avgOrderValue: round(totalRevenue / totalOrders), period: { from: input.dateFrom, to: input.dateTo } },
    revenueByDate,
    revenueByProduct: Object.entries(productMap)
      .map(([productId, p]) => ({ productId, totalRevenue: p.revenue, totalQuantity: p.qty, orderCount: p.orders }))
      .sort((a, b) => b.totalRevenue - a.totalRevenue),
  };
}

// Realtime - carrier
export async function getRealtimeData(input: OrderAnalyticsInput) {
  await new Promise((resolve) => setTimeout(resolve, 2000 + Math.random() * 2000));

  const orderRows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.storeId, input.storeId), gte(orders.createdAt, input.dateFrom), lte(orders.createdAt, input.dateTo)));

  if (!orderRows.length) return { carrierBreakdown: [] as { carrier: string; status: string; count: number }[] };

  const ids = orderRows.map((o) => o.id);
  const shipments = await db
    .select({ carrier: shipping.carrier, status: shipping.status })
    .from(shipping)
    .where(inArray(shipping.orderId, ids));

  const carrierStatusMap = new Map<string, number>();
  for (const s of shipments) {
    const key = `${s.carrier}::${s.status}`;
    carrierStatusMap.set(key, (carrierStatusMap.get(key) ?? 0) + 1);
  }

  return {
    carrierBreakdown: Array.from(carrierStatusMap.entries())
      .map(([key, count]) => { const [carrier, status] = key.split("::"); return { carrier, status, count }; })
      .sort((a, b) => a.carrier.localeCompare(b.carrier)),
  };
}

export type StableData = Awaited<ReturnType<typeof getStableData>>;
export type RealtimeData = Awaited<ReturnType<typeof getRealtimeData>>;
export type AnalyticsResult = StableData & RealtimeData & { computedAt: Date };

const round = (n: number) => Math.round(n * 100) / 100;
