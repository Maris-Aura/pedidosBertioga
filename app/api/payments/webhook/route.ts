import { NextRequest, NextResponse } from "next/server";
import { applyPaymentStatus } from "@/lib/apply-payment";
import { paymentStatusFromMp, readMpPayment, verifyMpWebhook } from "@/lib/mercadopago";
import { listStoreMercadoPago, loadStoreMercadoPago } from "@/lib/store-mercadopago";
import { getRemoteOrder } from "@/lib/remote-orders";

function paymentIdFrom(request: NextRequest, body: { data?: { id?: string | number }; id?: string }) {
  const query =
    request.nextUrl.searchParams.get("data.id") ||
    request.nextUrl.searchParams.get("id") ||
    "";
  return String(body.data?.id ?? body.id ?? query).trim();
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    type?: string;
    action?: string;
    data?: { id?: string | number };
    id?: string;
  };
  const dataId = paymentIdFrom(request, body);
  if (!dataId) return NextResponse.json({ ok: true });

  const storeId = request.nextUrl.searchParams.get("storeId") ?? "";
  const signature = {
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId,
  };

  let creds = storeId ? await loadStoreMercadoPago(storeId) : null;
  if (creds && !verifyMpWebhook({ secret: creds.webhookSecret, ...signature })) {
    return NextResponse.json({ error: "Assinatura inválida." }, { status: 401 });
  }
  if (!creds) {
    for (const item of await listStoreMercadoPago()) {
      if (verifyMpWebhook({ secret: item.webhookSecret, ...signature })) {
        creds = item;
        break;
      }
    }
  }
  if (!creds) return NextResponse.json({ ok: true });

  const topic =
    request.nextUrl.searchParams.get("type") ||
    request.nextUrl.searchParams.get("topic") ||
    body.type ||
    body.action ||
    "";
  if (topic && !topic.toLowerCase().includes("payment")) {
    return NextResponse.json({ ok: true });
  }

  try {
    const mp = await readMpPayment(dataId, creds.accessToken);
    const order = mp.externalReference ? await getRemoteOrder(mp.externalReference) : null;
    if (!order) return NextResponse.json({ ok: true });
    const paymentStatus = paymentStatusFromMp(mp.status);
    await applyPaymentStatus(order, paymentStatus, {
      mp_payment_id: mp.paymentId,
      mp_qr_code: mp.qrCode || order.mp_qr_code,
      mp_qr_base64: mp.qrBase64 || order.mp_qr_base64,
      mp_ticket_url: mp.ticketUrl || order.mp_ticket_url,
    });
  } catch {
    /* o cliente consulta o status em seguida */
  }
  return NextResponse.json({ ok: true });
}

export async function GET() {
  return NextResponse.json({ ok: true });
}
