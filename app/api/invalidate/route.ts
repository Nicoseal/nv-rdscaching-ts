import { NextRequest, NextResponse } from "next/server";
import { invalidateStoreCache, invalidateRealtimeCache, invalidateStableCache } from "@/src/server/services/cache";

export async function POST(req: NextRequest) {
  const { storeId, type } = await req.json() as { storeId: string; type: "all" | "realtime" | "stable" };
  if (!storeId) return NextResponse.json({ error: "Missing storeId" }, { status: 400 });

  const fn = type === "realtime" ? invalidateRealtimeCache : type === "stable" ? invalidateStableCache : invalidateStoreCache;
  return NextResponse.json(await fn(storeId));
}
