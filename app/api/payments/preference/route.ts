import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { appOrigin, mpNotificationUrl } from "@/lib/app-origin";
import { createWalletPreference } from "@/lib/mercadopago";
import { loadStoreMercadoPago } from "@/lib/store-mercadopago";
import { loadRemoteStore } from "@/lib/remote-store";
import { getRemoteOrder } from "@/lib/remote-orders";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "mp-pref"), 20, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde um pouco." }, { status: 429 });
  }

  const body = (await request.json()) as { orderId?: string };
  const order = body.orderId ? await getRemoteOrder(body.orderId) : null;
  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado." }, { status: 404 });
  }
  if (order.payment_method !== "card_online") {
    return NextResponse.json({ error: "Este pedido não é cartão online." }, { status: 400 });
  }
  if (order.payment_status === "paid") {
    return NextResponse.json({ error: "Este pedido já está pago." }, { status: 400 });
  }

  const creds = await loadStoreMercadoPago(order.store_id);
  if (!creds) {
    return NextResponse.json({ error: "Mercado Pago não está ligado nesta loja." }, { status: 400 });
  }

  const loaded = await loadRemoteStore(order.store_id);
  const store = loaded.data?.stores.find((item) => item.id === order.store_id);
  const slug = store?.slug || "";
  const origin = appOrigin(request);
  const statusUrl = slug ? `${origin}/${slug}/status/${order.id}` : `${origin}/`;
  const failureUrl = `${statusUrl}${statusUrl.includes("?") ? "&" : "?"}pagamento=falhou`;

  try {
    const created = await createWalletPreference({
      accessToken: creds.accessToken,
      orderId: order.id,
      amount: order.total_amount,
      title: `${store?.name ?? "Pedido"} #${String(order.display_number ?? "").padStart(4, "0")}`,
      email: order.customer_email || "cliente@pedido.local",
      name: order.customer_name,
      document: order.customer_document || undefined,
      notificationUrl: mpNotificationUrl(request, order.store_id),
      successUrl: statusUrl,
      pendingUrl: statusUrl,
      failureUrl,
    });
    if (!created.preferenceId) {
      return NextResponse.json({ error: "Não gerou a carteira. Tente de novo." }, { status: 502 });
    }
    return NextResponse.json({ preferenceId: created.preferenceId, initPoint: created.initPoint });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha na carteira.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
