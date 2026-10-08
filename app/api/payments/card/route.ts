import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { applyPaymentStatus } from "@/lib/apply-payment";
import { mpNotificationUrl } from "@/lib/app-origin";
import { cardDeclineMessage, createCardCharge, friendlyMpError, paymentStatusFromMp } from "@/lib/mercadopago";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";
import { getRemoteOrder } from "@/lib/remote-orders";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "mp-card"), 20, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde um pouco." }, { status: 429 });
  }

  const body = (await request.json()) as {
    orderId?: string;
    token?: string;
    paymentMethodId?: string;
    installments?: number;
    issuerId?: string;
    identification?: { type?: string; number?: string };
    email?: string;
  };

  const order = body.orderId ? await getRemoteOrder(body.orderId) : null;
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  }
  const creds = await loadStoreMercadoPago(order.store_id);
  if (!creds) {
    return NextResponse.json({ error: "Mercado Pago não está ligado nesta loja." }, { status: 400 });
  }
  if (order.payment_method !== "card_online") {
    return NextResponse.json({ error: "Este pedido não é cartão online." }, { status: 400 });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json({ ok: true, paymentStatus: "paid", order });
  }
  if (!body.token || !body.paymentMethodId) {
    return NextResponse.json({ error: "Dados do cartão incompletos." }, { status: 400 });
  }

  try {
    const email = (body.email || order.customer_email || "").trim();
    if (!email.includes("@") || email.endsWith(".local")) {
      return NextResponse.json(
        { error: "Informe um e-mail válido para o banco autorizar o cartão." },
        { status: 400 },
      );
    }
    const charged = await createCardCharge({
      accessToken: creds.accessToken,
      orderId: order.id,
      amount: order.total_amount,
      description: `Pedido ${order.display_number ?? order.id}`,
      email,
      token: body.token,
      paymentMethodId: body.paymentMethodId,
      installments: body.installments || 1,
      issuerId: body.issuerId,
      identification:
        body.identification?.type && body.identification.number
          ? { type: body.identification.type, number: body.identification.number }
          : order.customer_document
            ? { type: "CPF", number: order.customer_document }
            : undefined,
      notificationUrl: mpNotificationUrl(request, order.store_id),
    });
    const paymentStatus = paymentStatusFromMp(charged.status);
    const next = await applyPaymentStatus(
      order,
      charged.statusDetail === "pending_challenge" ? "pending" : paymentStatus,
      { mp_payment_id: charged.paymentId },
    );
    if (charged.statusDetail === "pending_challenge" && charged.threeDs) {
      return NextResponse.json({
        ok: true,
        paymentStatus: "pending",
        challenge: charged.threeDs,
        order: next,
      });
    }
    if (paymentStatus !== "paid") {
      return NextResponse.json(
        {
          error: cardDeclineMessage(charged.statusDetail),
          paymentStatus,
          statusDetail: charged.statusDetail,
          order: next,
        },
        { status: 402 },
      );
    }
    return NextResponse.json({ ok: true, paymentStatus, order: next });
  } catch (error) {
    return NextResponse.json(
      { error: friendlyMpError(error, "Não deu para cobrar este cartão agora.") },
      { status: 502 },
    );
  }
}
