import { NextRequest, NextResponse } from "next/server";
import { getRemoteOrder, saveRemoteOrder } from "@/lib/remote-orders";
import { isPicPayExpiredStatus, isPicPayPaidStatus, readPicPayStatus } from "@/lib/picpay-api";
import { loadStorePicPay } from "@/lib/store-picpay";
import type { PaymentStatus } from "@/lib/types";

export async function GET(request: NextRequest) {
  const orderId = request.nextUrl.searchParams.get("orderId") ?? "";
  if (!orderId) return NextResponse.json({ error: "Pedido obrigatório." }, { status: 400 });
  const order = await getRemoteOrder(orderId);
  if (!order) return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  if (order.payment_method !== "picpay") {
    return NextResponse.json({ paymentStatus: order.payment_status ?? null, order });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json({ paymentStatus: "paid", order });
  }

  const creds = await loadStorePicPay(order.store_id);
  const reference = order.picpay_reference || order.id;
  if (!creds) {
    return NextResponse.json({ paymentStatus: order.payment_status ?? "pending", order });
  }

  try {
    const remote = await readPicPayStatus(creds, reference);
    let paymentStatus: PaymentStatus = order.payment_status ?? "pending";
    if (isPicPayPaidStatus(remote.status)) paymentStatus = "paid";
    else if (isPicPayExpiredStatus(remote.status)) paymentStatus = "expired";
    if (paymentStatus !== order.payment_status) {
      const next = { ...order, payment_status: paymentStatus };
      await saveRemoteOrder(next);
      return NextResponse.json({ paymentStatus, order: next });
    }
    return NextResponse.json({ paymentStatus, order });
  } catch {
    return NextResponse.json({ paymentStatus: order.payment_status ?? "pending", order });
  }
}
