import { NextResponse } from "next/server";
import { getDbCallLog } from "@/src/server/services/cache";

export async function GET() {
  return NextResponse.json(await getDbCallLog());
}
