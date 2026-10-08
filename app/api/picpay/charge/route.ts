import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getRemoteOrder, saveRemoteOrder } from "@/lib/remote-orders";
import { createPicPayCharge } from "@/lib/picpay-api";
import { loadStorePicPay } from "@/lib/store-picpay";
import { digitsOnly } from "@/lib/format";
import type { OrderWithDetails } from "@/lib/types";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "picpay-charge"), 20, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde um pouco." }, { status: 429 });
  }

  const body = (await request.json()) as {
    order?: OrderWithDetails;
    orderId?: string;
    storeSlug?: string;
    document?: string;
  };

  const incoming = body.order;
  const orderId = incoming?.id || body.orderId || "";
  const existing = orderId ? await getRemoteOrder(orderId) : null;
  if (incoming?.id && !existing) {
    return NextResponse.json(
      { error: "Pedidos novos passam pelo checkout." },
      { status: 403 },
    );
  }
  const order = existing ?? incoming ?? null;
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  }
  if (order.payment_method !== "picpay") {
    return NextResponse.json({ error: "Este pedido não é PicPay." }, { status: 400 });
  }

  const creds = await loadStorePicPay(order.store_id);
  if (!creds) {
    return NextResponse.json(
      { error: "A loja ainda não ligou a API do PicPay." },
      { status: 400 },
    );
  }

  const document = digitsOnly(body.document || order.customer_document || "");
  if (document.length !== 11) {
    return NextResponse.json({ error: "Informe um CPF válido." }, { status: 400 });
  }

  const origin = request.nextUrl.origin;
  const slug = body.storeSlug || "";
  try {
    const charge = await createPicPayCharge({
      creds,
      referenceId: order.id,
      value: order.total_amount,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      document,
      callbackUrl: `${origin}/api/picpay/callback`,
      returnUrl: slug ? `${origin}/${slug}/status/${order.id}` : origin,
    });
    const next: OrderWithDetails = {
      ...order,
      customer_document: document,
      payment_status: "pending",
      picpay_reference: charge.referenceId,
      picpay_payment_url: charge.paymentUrl,
      picpay_qr: charge.qrBase64,
    };
    await saveRemoteOrder(next);
    return NextResponse.json({
      ok: true,
      paymentUrl: charge.paymentUrl,
      qr: charge.qrBase64,
      order: next,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha no PicPay.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
