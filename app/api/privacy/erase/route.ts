import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { deleteRemoteOrdersByPhone } from "@/lib/remote-orders";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "privacy-erase"), 8, 15 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Tente mais tarde." }, { status: 429 });
  }
  const body = (await request.json()) as { storeId?: string; phone?: string };
  const storeId = body.storeId?.trim() ?? "";
  const phone = body.phone?.replace(/\D/g, "") ?? "";
  if (!storeId || phone.length < 10) {
    return NextResponse.json({ error: "Informe a loja e o WhatsApp." }, { status: 400 });
  }
  const removed = await deleteRemoteOrdersByPhone(storeId, phone);
  return NextResponse.json({ ok: true, removed });
}
