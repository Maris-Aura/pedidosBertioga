import { NextRequest, NextResponse } from "next/server";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";

export async function GET(request: NextRequest) {
  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  if (!storeId) {
    return NextResponse.json({ enabled: false, publicKey: "" });
  }
  const creds = await loadStoreMercadoPago(storeId);
  return NextResponse.json({
    enabled: Boolean(creds),
    publicKey: creds?.publicKey ?? "",
  });
}
