import { NextRequest, NextResponse } from "next/server";
import { getRemoteOrder, saveRemoteOrder } from "@/lib/remote-orders";
import { isPicPayExpiredStatus, isPicPayPaidStatus, readPicPayStatus } from "@/lib/picpay-api";
import { loadStorePicPay } from "@/lib/store-picpay";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { referenceId?: string };
  const referenceId = body.referenceId?.trim() ?? "";
  if (!referenceId) return NextResponse.json({ ok: true });

  const order = await getRemoteOrder(referenceId);
  if (!order) return NextResponse.json({ ok: true });

  const creds = await loadStorePicPay(order.store_id);
  const incomingToken = request.headers.get("x-seller-token") ?? "";
  if (creds && incomingToken && incomingToken !== creds.sellerToken) {
    return NextResponse.json({ error: "Token inválido." }, { status: 401 });
  }
  if (!creds) return NextResponse.json({ ok: true });

  try {
    const remote = await readPicPayStatus(creds, order.picpay_reference || order.id);
    let paymentStatus = order.payment_status ?? "pending";
    if (isPicPayPaidStatus(remote.status)) paymentStatus = "paid";
    else if (isPicPayExpiredStatus(remote.status)) paymentStatus = "expired";
    if (paymentStatus !== order.payment_status) {
      await saveRemoteOrder({ ...order, payment_status: paymentStatus });
    }
  } catch {
    /* o cliente/consulta depois confirma */
  }
  return NextResponse.json({ ok: true });
}
