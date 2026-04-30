import { NextResponse } from "next/server";
import { getCacheMetrics } from "@/src/server/services/cache";

export async function GET() {
  return NextResponse.json(await getCacheMetrics());
}
