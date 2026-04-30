import { NextRequest, NextResponse } from "next/server";
import { getCachedAnalytics } from "@/src/server/services/cache";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const storeId = searchParams.get("storeId") ?? "";
  const dateFrom = new Date(searchParams.get("dateFrom") ?? "");
  const dateTo = new Date(searchParams.get("dateTo") ?? "");

  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 });

  return NextResponse.json(await getCachedAnalytics({ storeId, dateFrom, dateTo }));
}
