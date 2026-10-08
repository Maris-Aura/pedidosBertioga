import { NextRequest, NextResponse } from "next/server";
import { storeHasPicPayApi } from "@/lib/store-picpay";

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  if (!storeId) return NextResponse.json({ ready: false });
  return NextResponse.json({ ready: await storeHasPicPayApi(storeId) });
}
