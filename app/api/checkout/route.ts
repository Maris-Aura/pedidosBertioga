import { NextRequest, NextResponse } from "next/server";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { runServerCheckout, type ServerCheckoutInput } from "@/lib/server-checkout";
import type { CheckoutLine } from "@/lib/order-pricing";

export async function POST(request: NextRequest) {
  const limited = rateLimit(clientKey(request, "checkout"), 20, 10 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Muitos pedidos. Tente de novo em instantes." },
      { status: 429 },
    );
  }

  const body = (await request.json()) as Partial<ServerCheckoutInput> & {
    items?: {
      productId?: string;
      quantity?: number;
      observation?: string;
      options?: { optionTitle?: string; name?: string }[];
    }[];
  };

  const lines: CheckoutLine[] = (body.lines ?? body.items ?? []).flatMap((item) => {
    if (!item?.productId) return [];
    return [
      {
        productId: item.productId,
        quantity: item.quantity ?? 1,
        observation: item.observation,
        options: (item.options ?? [])
          .filter((option): option is { optionTitle: string; name: string } =>
            Boolean(option.optionTitle && option.name),
          ),
      },
    ];
  });

  if (!body.storeId || !body.paymentMethod || !body.orderType) {
    return NextResponse.json({ error: "Pedido incompleto." }, { status: 400 });
  }

  const result = await runServerCheckout(request, {
    storeId: body.storeId,
    storeSlug: (body as { storeSlug?: string }).storeSlug,
    customerName: body.customerName ?? "",
    customerPhone: body.customerPhone ?? "",
    customerEmail: body.customerEmail,
    customerDocument: body.customerDocument,
    orderType: body.orderType,
    address: body.address ?? null,
    neighborhoodId: body.neighborhoodId ?? null,
    paymentMethod: body.paymentMethod,
    paymentDetail: body.paymentDetail,
    changeFor: body.changeFor,
    notes: body.notes,
    couponCode: body.couponCode,
    scheduled_for: body.scheduled_for,
    lines,
  });

  if (result.error || !result.order) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    order: result.order,
    publicKey: result.publicKey,
    mercadopago: result.mercadopago,
    needsCard: result.needsCard,
    preferenceId: result.preferenceId,
    initPoint: result.initPoint,
  });
}
