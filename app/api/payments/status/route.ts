import { NextRequest, NextResponse } from "next/server";
import { applyPaymentStatus } from "@/lib/apply-payment";
import { findMpPaymentByOrder, paymentStatusFromMp, readMpPayment } from "@/lib/mercadopago";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";
import { getRemoteOrder } from "@/lib/remote-orders";
import { isPicPayExpiredStatus, isPicPayPaidStatus, readPicPayStatus } from "@/lib/picpay-api";
import { loadStorePicPay } from "@/lib/store-picpay";
import type { PaymentStatus } from "@/lib/types";

export async function GET(request: NextRequest) {
  const orderId = request.nextUrl.searchParams.get("orderId") ?? "";
  if (!orderId) {
    return NextResponse.json({ error: "Pedido obrigatório." }, { status: 400 });
  }
  const order = await getRemoteOrder(orderId);
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  }

  if (order.payment_status === "paid") {
    return NextResponse.json({ paymentStatus: "paid", order });
  }

  if (order.mp_payment_id) {
    const creds = await loadStoreMercadoPago(order.store_id);
    if (creds) {
      try {
        const mp = await readMpPayment(order.mp_payment_id, creds.accessToken);
        const paymentStatus = paymentStatusFromMp(mp.status);
        if (paymentStatus !== order.payment_status) {
          const next = await applyPaymentStatus(order, paymentStatus, {
            mp_payment_id: mp.paymentId,
            mp_qr_code: mp.qrCode || order.mp_qr_code,
            mp_qr_base64: mp.qrBase64 || order.mp_qr_base64,
            mp_ticket_url: mp.ticketUrl || order.mp_ticket_url,
          });
          return NextResponse.json({ paymentStatus, order: next });
        }
      } catch {
        /* mantém o pedido local */
      }
    }
  } else if (order.payment_method === "card_online") {
    const creds = await loadStoreMercadoPago(order.store_id);
    if (creds) {
      try {
        const mp = await findMpPaymentByOrder(order.id, creds.accessToken);
        if (mp) {
          const paymentStatus = paymentStatusFromMp(mp.status);
          if (paymentStatus !== order.payment_status) {
            const next = await applyPaymentStatus(order, paymentStatus, {
              mp_payment_id: mp.paymentId,
            });
            return NextResponse.json({ paymentStatus, order: next });
          }
        }
      } catch {
        /* consulta depois */
      }
    }
  }

  if (order.payment_method === "picpay") {
    const creds = await loadStorePicPay(order.store_id);
    if (creds) {
      try {
        const remote = await readPicPayStatus(creds, order.picpay_reference || order.id);
        let paymentStatus: PaymentStatus = order.payment_status ?? "pending";
        if (isPicPayPaidStatus(remote.status)) paymentStatus = "paid";
        else if (isPicPayExpiredStatus(remote.status)) paymentStatus = "expired";
        if (paymentStatus !== order.payment_status) {
          const next = await applyPaymentStatus(order, paymentStatus);
          return NextResponse.json({ paymentStatus, order: next });
        }
      } catch {
        /* consulta depois */
      }
    }
  }

  return NextResponse.json({
    paymentStatus: order.payment_status ?? null,
    order,
  });
}
