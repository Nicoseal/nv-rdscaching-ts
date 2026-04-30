import { NextRequest, NextResponse } from "next/server";
import { getStableData, getRealtimeData } from "@/src/server/data/orders";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get("storeId") ?? "";
  const dateFrom = new Date(searchParams.get("dateFrom") ?? "");
  const dateTo = new Date(searchParams.get("dateTo") ?? "");

  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 });

  const [stable, realtime] = await Promise.all([
    getStableData({ storeId, dateFrom, dateTo }),
    getRealtimeData({ storeId, dateFrom, dateTo }),
  ]);
  return NextResponse.json({ ...stable, ...realtime, computedAt: new Date() });
}
